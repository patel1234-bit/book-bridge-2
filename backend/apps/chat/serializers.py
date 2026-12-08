from rest_framework import serializers
from apps.users.models import User
from .models import ChatMessage

SYSTEM_SUPPORT_EMAIL = 'support@bookbridge.local'


class ChatMessageSerializer(serializers.ModelSerializer):
    sender_email = serializers.EmailField(source='sender.email', read_only=True)
    sender_name = serializers.CharField(source='sender.full_name', read_only=True)
    receiver_name = serializers.SerializerMethodField()
    receiver_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = ChatMessage
        fields = (
            'id', 'sender', 'sender_name', 'sender_email',
            'receiver_email', 'receiver_name', 'receiver_id',
            'book_title', 'text', 'timestamp'
        )
        read_only_fields = ('id', 'sender', 'sender_name', 'sender_email', 'receiver_name', 'timestamp')

    def get_receiver_name(self, obj):
        email = (obj.receiver_email or '').strip().lower()
        if not email:
            return ''
        if email == SYSTEM_SUPPORT_EMAIL:
            return 'BookBridge Support'
        receiver_map = self.context.get('receiver_names_map')
        if receiver_map is not None:
            return receiver_map.get(email, email.split('@')[0])
        user = User.objects.filter(email__iexact=email).only('full_name').first()
        if user and user.full_name:
            return user.full_name
        return email.split('@')[0]

    def validate_text(self, value):
        cleaned = (value or '').strip()
        if not cleaned:
            raise serializers.ValidationError('Message text cannot be empty.')
        return cleaned

    def validate(self, attrs):
        request = self.context.get('request')
        sender = getattr(request, 'user', None)

        receiver_id = attrs.pop('receiver_id', None)
        receiver_email = (attrs.get('receiver_email') or '').strip().lower()

        target_user = None
        if receiver_id is not None:
            target_user = User.objects.filter(pk=receiver_id, is_active=True).first()
            if not target_user:
                raise serializers.ValidationError({'receiver_id': 'Recipient user not found.'})
            receiver_email = target_user.email.strip().lower()
            attrs['receiver_email'] = receiver_email
        elif receiver_email:
            if receiver_email != SYSTEM_SUPPORT_EMAIL:
                target_user = User.objects.filter(email__iexact=receiver_email, is_active=True).first()
                if not target_user:
                    raise serializers.ValidationError({'receiver_email': 'Recipient account does not exist.'})
                receiver_email = target_user.email.strip().lower()
                attrs['receiver_email'] = receiver_email
        else:
            raise serializers.ValidationError({'receiver_email': 'Either receiver_email or receiver_id is required.'})

        if sender and sender.email and receiver_email == sender.email.strip().lower():
            raise serializers.ValidationError({'receiver_email': 'You cannot send messages to yourself.'})

        return attrs
