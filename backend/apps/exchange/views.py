from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError, PermissionDenied
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Q
from apps.books.models import Book
from apps.notifications.models import push_notification
from .models import ExchangeProposal
from .serializers import ExchangeProposalSerializer


_EXCHANGE_RELATED = (
    'proposer',
    'proposer__college',
    'proposer__department',
    'target_book',
    'target_book__seller',
    'target_book__seller__college',
    'target_book__seller__department',
    'offered_book',
    'offered_book__seller',
    'offered_book__seller__college',
    'offered_book__seller__department',
)


def _is_scoped_admin_qs(user, base_qs):
    role = getattr(user, 'role', '').upper()
    if user.is_superuser or user.is_staff or role in ('SUPER_ADMIN', 'ADMIN'):
        return base_qs
    if role == 'COLLEGE_ADMIN':
        if not user.college_id:
            return base_qs
        return base_qs.filter(Q(target_book__seller__college_id=user.college_id) | Q(proposer__college_id=user.college_id))
    if role == 'DEPT_ADMIN':
        if not user.department_id:
            return base_qs if not user.college_id else base_qs.filter(target_book__seller__college_id=user.college_id)
        return base_qs.filter(Q(target_book__seller__department_id=user.department_id) | Q(proposer__department_id=user.department_id))
    return None


class ExchangeProposalListCreateView(generics.ListCreateAPIView):
    serializer_class = ExchangeProposalSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        base_qs = ExchangeProposal.objects.all().select_related(*_EXCHANGE_RELATED)
        admin_qs = _is_scoped_admin_qs(user, base_qs)
        if admin_qs is not None:
            return admin_qs.order_by('-created_at')

        return base_qs.filter(
            Q(proposer=user) | Q(target_book__seller=user)
        ).order_by('-created_at')

    def perform_create(self, serializer):
        with transaction.atomic():
            target_book = Book.objects.select_for_update().get(pk=serializer.validated_data['target_book'].pk)
            if target_book.status != 'Available' or target_book.mode != 'exchange':
                raise ValidationError({'target_book': 'Target book is no longer available for exchange.'})
            instance = serializer.save(proposer=self.request.user)

            if target_book.seller and target_book.seller_id != self.request.user.id:
                push_notification(
                    recipient=target_book.seller,
                    title="New Exchange Proposal",
                    message=f"{self.request.user.full_name or self.request.user.email} proposed an exchange for '{target_book.title}'.",
                    notification_type='SWAP_PROPOSAL',
                    link='/exchange.html'
                )

            from apps.analytics.models import log_activity
            log_activity(
                request=self.request,
                user=self.request.user,
                action='EXCHANGE_PROPOSAL',
                title=f"Exchange proposed for: {instance.target_book.title}",
                details={
                    'proposal_id': str(instance.id),
                    'target_book_id': instance.target_book.id,
                    'target_book_title': instance.target_book.title,
                    'offered_book_title': instance.offered_book_title or (instance.offered_book.title if instance.offered_book else None)
                }
            )


class ExchangeProposalDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ExchangeProposalSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        base_qs = ExchangeProposal.objects.all().select_related(*_EXCHANGE_RELATED)
        admin_qs = _is_scoped_admin_qs(user, base_qs)
        if admin_qs is not None:
            return admin_qs
        return base_qs.filter(Q(proposer=user) | Q(target_book__seller=user))

    def perform_update(self, serializer):
        with transaction.atomic():
            # Lock parent Book(s) in deterministic PK order BEFORE locking ExchangeProposal to avoid InnoDB deadlocks
            book_ids = [serializer.instance.target_book_id]
            if serializer.instance.offered_book_id:
                book_ids.append(serializer.instance.offered_book_id)
            locked_books = {
                b.id: b
                for b in Book.objects.select_for_update().filter(pk__in=sorted(set(book_ids))).order_by('pk')
            }
            target_book = locked_books[serializer.instance.target_book_id]
            offered_book = locked_books.get(serializer.instance.offered_book_id)

            locked_proposal = ExchangeProposal.objects.select_for_update().get(pk=serializer.instance.pk)
            prev_status = locked_proposal.status

            new_status = serializer.validated_data.get('status', prev_status)
            if new_status != prev_status and prev_status in ('rejected', 'completed'):
                raise ValidationError({'status': f"This exchange proposal has already been {prev_status}."})

            if new_status == 'accepted' and prev_status != 'accepted':
                if target_book.status != 'Available':
                    raise ValidationError({'status': 'This book has already been reserved or exchanged.'})
                target_book.status = 'Reserved'
                target_book.save(update_fields=['status', 'updated_at'])
                if offered_book and offered_book.status == 'Available':
                    offered_book.status = 'Reserved'
                    offered_book.save(update_fields=['status', 'updated_at'])
                # Reject competing pending proposals for the same book
                ExchangeProposal.objects.filter(
                    target_book=target_book, status='pending'
                ).exclude(pk=locked_proposal.pk).update(status='rejected')

            elif new_status == 'rejected' and prev_status == 'accepted':
                if target_book.status == 'Reserved':
                    target_book.status = 'Available'
                    target_book.save(update_fields=['status', 'updated_at'])
                if offered_book and offered_book.status == 'Reserved':
                    offered_book.status = 'Available'
                    offered_book.save(update_fields=['status', 'updated_at'])

            elif new_status == 'completed' and prev_status != 'completed':
                if target_book.status not in ('Available', 'Reserved'):
                    raise ValidationError({'status': 'Target book has already been finalized.'})
                target_book.status = 'Exchanged'
                target_book.save(update_fields=['status', 'updated_at'])
                if offered_book and offered_book.status in ('Available', 'Reserved'):
                    offered_book.status = 'Exchanged'
                    offered_book.save(update_fields=['status', 'updated_at'])
                ExchangeProposal.objects.filter(
                    target_book=target_book, status='pending'
                ).exclude(pk=locked_proposal.pk).update(status='rejected')

            instance = serializer.save()

            if new_status != prev_status:
                if instance.proposer and instance.proposer_id != self.request.user.id:
                    push_notification(
                        recipient=instance.proposer,
                        title=f"Exchange Proposal {instance.status.title()}",
                        message=f"Your exchange proposal for '{target_book.title}' is now {instance.status}.",
                        notification_type='SWAP_UPDATE',
                        link='/exchange.html'
                    )
                if target_book.seller and target_book.seller_id != self.request.user.id:
                    push_notification(
                        recipient=target_book.seller,
                        title=f"Exchange {instance.status.title()}",
                        message=f"Exchange for '{target_book.title}' was updated to {instance.status}.",
                        notification_type='SWAP_UPDATE',
                        link='/exchange.html'
                    )

            from apps.analytics.models import log_activity
            log_activity(
                request=self.request,
                user=self.request.user,
                action='EXCHANGE_STATUS',
                title=f"Exchange proposal {instance.status.upper()} for: {target_book.title}",
                details={
                    'proposal_id': str(instance.id),
                    'status': instance.status,
                    'target_book_title': target_book.title
                }
            )

    def perform_destroy(self, instance):
        if instance.status != 'pending':
            raise PermissionDenied("Only pending exchange proposals can be deleted.")
        super().perform_destroy(instance)
