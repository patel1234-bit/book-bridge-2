import logging
from django.core.cache import cache
from django.db.models import Q
from django.db.models.functions import Lower
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.users.models import User
from apps.notifications.models import Notification, push_notification
from apps.analytics.models import log_activity
from .models import ChatMessage
from .serializers import ChatMessageSerializer, SYSTEM_SUPPORT_EMAIL

logger = logging.getLogger('apps.chat')


def _build_receiver_names_map(messages):
    emails = {
        (m.receiver_email or '').strip().lower()
        for m in messages
        if m.receiver_email
    }
    emails.discard('')
    emails.discard(SYSTEM_SUPPORT_EMAIL)
    if not emails:
        return {}
    return {
        u.email.strip().lower(): (u.full_name or u.email.split('@')[0])
        for u in User.objects.annotate(email_lower=Lower('email')).filter(email_lower__in=emails).only('email', 'full_name')
    }


def _block_cache_key(user_a_id, user_b_email):
    return f"chat_block:{user_a_id}:{(user_b_email or '').strip().lower()}"


def _room_name_for_users(user_a_id, user_b_id):
    ids = sorted([str(user_a_id), str(user_b_id)])
    return f"room_{ids[0]}_{ids[1]}"


def _broadcast_chat_message(sender_user, partner_user, msg):
    if not partner_user:
        return
    try:
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync
        channel_layer = get_channel_layer()
        if not channel_layer:
            return
        room_name = _room_name_for_users(sender_user.id, partner_user.id)
        async_to_sync(channel_layer.group_send)(
            f"chat_{room_name}",
            {
                'type': 'chat_event',
                'event_type': 'message',
                'id': msg.id,
                'sender': sender_user.full_name or sender_user.email,
                'sender_id': str(sender_user.id),
                'sender_email': sender_user.email,
                'receiver_email': msg.receiver_email,
                'book_title': msg.book_title or '',
                'message': msg.text,
                'timestamp': msg.timestamp.isoformat(),
            }
        )
    except Exception:
        logger.exception("Failed to broadcast chat message to WebSocket room")


class ChatMessageListCreateView(generics.ListCreateAPIView):
    serializer_class = ChatMessageSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        my_email = (user.email or '').strip().lower()
        target_email = (self.request.query_params.get('with') or '').strip().lower()

        if target_email:
            return ChatMessage.objects.filter(
                (Q(sender=user) & Q(receiver_email__iexact=target_email)) |
                (Q(sender__email__iexact=target_email) & Q(receiver_email__iexact=my_email))
            ).select_related('sender').order_by('timestamp')

        return ChatMessage.objects.filter(
            Q(sender=user) | Q(receiver_email__iexact=my_email)
        ).select_related('sender').order_by('timestamp')

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        msgs = list(queryset)
        ctx = self.get_serializer_context()
        ctx['receiver_names_map'] = _build_receiver_names_map(msgs)
        serializer = self.get_serializer(msgs, many=True, context=ctx)
        return Response(serializer.data)

    def perform_create(self, serializer):
        msg = serializer.save(sender=self.request.user)
        if msg.receiver_email:
            recipient = User.objects.filter(email__iexact=msg.receiver_email, is_active=True).first()
            if recipient and recipient.id != self.request.user.id:
                if cache.get(_block_cache_key(recipient.id, self.request.user.email)):
                    return
                try:
                    push_notification(
                        recipient=recipient,
                        title=f"New message from {self.request.user.full_name or self.request.user.email}",
                        message=f"{msg.text[:100]}",
                        notification_type='MESSAGE',
                        link='/dashboard.html?tab=messages'
                    )
                except Exception:
                    logger.exception(
                        "Failed to create notification for chat message to %s", msg.receiver_email
                    )
                _broadcast_chat_message(self.request.user, recipient, msg)


class ChatInboxView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        target_email = (request.query_params.get('with') or '').strip().lower()
        my_email = (request.user.email or '').strip().lower()
        if target_email:
            messages = ChatMessage.objects.filter(
                (Q(sender=request.user) & Q(receiver_email__iexact=target_email)) |
                (Q(sender__email__iexact=target_email) & Q(receiver_email__iexact=my_email))
            ).select_related('sender').order_by('timestamp')
        else:
            messages = ChatMessage.objects.filter(
                Q(sender=request.user) | Q(receiver_email__iexact=my_email)
            ).select_related('sender').order_by('timestamp')

        msgs = list(messages)
        serializer = ChatMessageSerializer(
            msgs, many=True, context={'receiver_names_map': _build_receiver_names_map(msgs)}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class ConversationListView(APIView):
    """
    GET /api/conversations or /api/conversations/
    POST /api/conversations or /api/conversations/
    Provides aggregated conversation list for the active authenticated student.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        my_email = (request.user.email or '').strip().lower()
        messages = ChatMessage.objects.filter(
            Q(sender=request.user) | Q(receiver_email__iexact=my_email)
        ).select_related('sender').order_by('timestamp')

        conversations_map = {}
        for m in messages:
            sender_email = (m.sender.email if m.sender else '').strip().lower()
            receiver_email = (m.receiver_email or '').strip().lower()
            partner_email = receiver_email if sender_email == my_email else sender_email
            if not partner_email or partner_email == my_email:
                continue
            conversations_map[partner_email] = m

        partner_emails = list(conversations_map.keys())
        partner_users = {
            u.email.strip().lower(): u
            for u in User.objects.annotate(email_lower=Lower('email')).filter(email_lower__in=partner_emails)
        }

        unread_notifs = Notification.objects.filter(
            recipient=request.user,
            notification_type='MESSAGE',
            is_read=False
        ).values_list('title', flat=True)

        results = []
        for partner_email, last_msg in conversations_map.items():
            partner_user = partner_users.get(partner_email)
            partner_name = (partner_user.full_name if partner_user else '') or partner_email.split('@')[0]
            partner_id = str(partner_user.id) if partner_user else partner_email
            avatar_url = getattr(partner_user, 'avatar_url', '') if partner_user else ''

            unread_count = sum(
                1 for t in unread_notifs
                if partner_name.lower() in (t or '').lower() or partner_email in (t or '').lower()
            )

            results.append({
                'id': partner_email,
                'bookId': '',
                'bookTitle': last_msg.book_title or '',
                'book': {
                    'title': last_msg.book_title or '',
                    'mode': 'sell',
                    'price': 0,
                },
                'partnerEmail': partner_email,
                'partnerName': partner_name,
                'roomName': _room_name_for_users(request.user.id, partner_user.id) if partner_user else '',
                'otherUser': {
                    'id': partner_id,
                    'name': partner_name,
                    'email': partner_email,
                    'avatarUrl': avatar_url,
                    'role': getattr(partner_user, 'role', 'student') if partner_user else 'student',
                },
                'iApprovedWhatsapp': False,
                'partnerApprovedWhatsapp': False,
                'lastMessage': last_msg.text,
                'lastMessageText': last_msg.text,
                'lastTimestamp': last_msg.timestamp.isoformat(),
                'lastMessageAt': last_msg.timestamp.isoformat(),
                'unreadCount': unread_count,
            })

        results.sort(key=lambda x: x['lastMessageAt'], reverse=True)
        return Response(results, status=status.HTTP_200_OK)

    def post(self, request):
        recipient_email = (request.data.get('recipientEmail') or request.data.get('recipient_email') or '').strip().lower()
        recipient_id = request.data.get('recipientId') or request.data.get('recipient_id')
        book_id = request.data.get('bookId') or request.data.get('book_id')

        partner_user = None
        if recipient_id:
            try:
                partner_user = User.objects.filter(pk=recipient_id, is_active=True).first()
            except Exception:
                partner_user = None
        if not partner_user and recipient_email:
            partner_user = User.objects.filter(email__iexact=recipient_email, is_active=True).first()

        if not partner_user and recipient_email != SYSTEM_SUPPORT_EMAIL:
            return Response({'error': 'Recipient student account not found.'}, status=status.HTTP_404_NOT_FOUND)

        if partner_user and partner_user.id == request.user.id:
            return Response({'error': 'Cannot start a conversation with yourself.'}, status=status.HTTP_400_BAD_REQUEST)

        final_email = partner_user.email if partner_user else recipient_email
        final_name = (partner_user.full_name if partner_user else '') or 'BookBridge Support'

        return Response({
            'id': final_email,
            'bookId': book_id or '',
            'roomName': _room_name_for_users(request.user.id, partner_user.id) if partner_user else '',
            'otherUser': {
                'id': str(partner_user.id) if partner_user else final_email,
                'name': final_name,
                'email': final_email,
                'avatarUrl': getattr(partner_user, 'avatar_url', '') if partner_user else '',
                'role': getattr(partner_user, 'role', 'student') if partner_user else 'student',
            },
            'iApprovedWhatsapp': False,
            'partnerApprovedWhatsapp': False,
            'lastMessageText': '',
            'lastMessageAt': None,
            'unreadCount': 0,
        }, status=status.HTTP_200_OK)


class ConversationMessagesView(APIView):
    """
    GET /api/conversations/<conversation_id>/messages
    POST /api/conversations/<conversation_id>/messages
    """
    permission_classes = [permissions.IsAuthenticated]

    def _resolve_partner(self, conversation_id):
        cid = (conversation_id or '').strip()
        if '@' in cid:
            if cid.lower() == SYSTEM_SUPPORT_EMAIL:
                return None, SYSTEM_SUPPORT_EMAIL
            user = User.objects.filter(email__iexact=cid, is_active=True).first()
            return user, (user.email if user else None)
        try:
            user = User.objects.filter(pk=cid, is_active=True).first()
            return user, (user.email if user else None)
        except Exception:
            return None, None

    def get(self, request, conversation_id):
        partner_user, partner_email = self._resolve_partner(conversation_id)
        if not partner_email:
            return Response({'error': 'Conversation partner not found.'}, status=status.HTTP_404_NOT_FOUND)

        my_email = (request.user.email or '').strip().lower()
        messages = ChatMessage.objects.filter(
            (Q(sender=request.user) & Q(receiver_email__iexact=partner_email)) |
            (Q(sender__email__iexact=partner_email) & Q(receiver_email__iexact=my_email))
        ).select_related('sender').order_by('timestamp')

        # Mark unread message notifications from this partner as read
        partner_label = (partner_user.full_name if partner_user else '') or partner_email
        Notification.objects.filter(
            recipient=request.user,
            notification_type='MESSAGE',
            is_read=False
        ).filter(Q(title__icontains=partner_label) | Q(title__icontains=partner_email)).update(is_read=True)

        msgs = list(messages)
        serializer = ChatMessageSerializer(
            msgs, many=True, context={'receiver_names_map': _build_receiver_names_map(msgs)}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, conversation_id):
        text = str(request.data.get('text') or '').strip()
        if not text:
            return Response({'error': 'Message text is required'}, status=status.HTTP_400_BAD_REQUEST)

        partner_user, partner_email = self._resolve_partner(conversation_id)
        if not partner_email:
            return Response({'error': 'Recipient account does not exist.'}, status=status.HTTP_404_NOT_FOUND)

        if partner_email.lower() == (request.user.email or '').strip().lower():
            return Response({'error': 'You cannot send messages to yourself.'}, status=status.HTTP_400_BAD_REQUEST)

        if partner_user and cache.get(_block_cache_key(partner_user.id, request.user.email)):
            return Response({'error': 'You cannot send messages to this user.'}, status=status.HTTP_403_FORBIDDEN)

        book_title = (request.data.get('bookTitle') or request.data.get('book_title') or '')[:255]

        msg = ChatMessage.objects.create(
            sender=request.user,
            receiver_email=partner_email,
            book_title=book_title,
            text=text
        )

        if partner_user:
            push_notification(
                recipient=partner_user,
                title=f"New message from {request.user.full_name or request.user.email}",
                message=text[:100],
                notification_type='MESSAGE',
                link='/dashboard.html?tab=messages'
            )
            _broadcast_chat_message(request.user, partner_user, msg)

        return Response(ChatMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class ConversationWhatsAppView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, conversation_id):
        return Response({
            'mine': False,
            'partner': False,
            'whatsapp': None
        }, status=status.HTTP_200_OK)


class ConversationWhatsAppApproveView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, conversation_id):
        return Response({
            'success': False,
            'message': 'Direct in-app live chat is enforced for student privacy.'
        }, status=status.HTTP_200_OK)


class ConversationReportView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, conversation_id):
        reason = str(request.data.get('reason') or 'Inappropriate behavior in chat')[:255]
        log_activity(
            request=request,
            user=request.user,
            action='REGISTER',
            title=f"Chat report submitted against {conversation_id}",
            details={'sub_action': 'CHAT_REPORT', 'reported_partner': str(conversation_id), 'reason': reason}
        )
        return Response({
            'success': True,
            'message': 'Report received and logged for administrator review.'
        }, status=status.HTTP_200_OK)


class ConversationBlockView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, conversation_id):
        partner_email = str(conversation_id).strip().lower()
        if '@' not in partner_email:
            p_user = User.objects.filter(pk=partner_email).first()
            partner_email = p_user.email.strip().lower() if p_user else partner_email
        cache.set(_block_cache_key(request.user.id, partner_email), True, timeout=60 * 60 * 24 * 365)
        log_activity(
            request=request,
            user=request.user,
            action='REGISTER',
            title=f"Blocked chat partner {partner_email}",
            details={'sub_action': 'CHAT_BLOCK', 'blocked_partner': partner_email}
        )
        return Response({
            'success': True,
            'message': 'Partner blocked. They can no longer send you messages.'
        }, status=status.HTTP_200_OK)
