from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError, PermissionDenied
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Q
from apps.books.models import Book
from apps.notifications.models import push_notification
from .models import DonationClaim
from .serializers import DonationClaimSerializer


_DONATION_RELATED = (
    'claimer',
    'claimer__college',
    'claimer__department',
    'book',
    'book__seller',
    'book__seller__college',
    'book__seller__department',
)


def _is_scoped_admin_qs(user, base_qs):
    role = getattr(user, 'role', '').upper()
    if user.is_superuser or user.is_staff or role in ('SUPER_ADMIN', 'ADMIN'):
        return base_qs
    if role == 'COLLEGE_ADMIN':
        if not user.college_id:
            return base_qs
        return base_qs.filter(Q(book__seller__college_id=user.college_id) | Q(claimer__college_id=user.college_id))
    if role == 'DEPT_ADMIN':
        if not user.department_id:
            return base_qs if not user.college_id else base_qs.filter(book__seller__college_id=user.college_id)
        return base_qs.filter(Q(book__seller__department_id=user.department_id) | Q(claimer__department_id=user.department_id))
    return None


class DonationClaimListCreateView(generics.ListCreateAPIView):
    serializer_class = DonationClaimSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        base_qs = DonationClaim.objects.all().select_related(*_DONATION_RELATED)
        admin_qs = _is_scoped_admin_qs(user, base_qs)
        if admin_qs is not None:
            return admin_qs.order_by('-created_at')

        return base_qs.filter(
            Q(claimer=user) | Q(book__seller=user)
        ).order_by('-created_at')

    def perform_create(self, serializer):
        with transaction.atomic():
            book = Book.objects.select_for_update().get(pk=serializer.validated_data['book'].pk)
            if book.mode != 'donate' or book.status != 'Available':
                raise ValidationError({'book': 'This book is no longer available for donation.'})
            instance = serializer.save(claimer=self.request.user)

            if book.seller and book.seller_id != self.request.user.id:
                push_notification(
                    recipient=book.seller,
                    title="New Donation Request",
                    message=f"{self.request.user.full_name or self.request.user.email} requested your donated book '{book.title}'.",
                    notification_type='DONATION_CLAIM',
                    link='/donate.html'
                )

            from apps.analytics.models import log_activity
            log_activity(
                request=self.request,
                user=self.request.user,
                action='DONATION_CLAIM',
                title=f"Donation claimed for: {book.title}",
                details={
                    'claim_id': instance.id,
                    'book_id': book.id,
                    'book_title': book.title,
                    'message': instance.message
                }
            )


class DonationClaimDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = DonationClaimSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        base_qs = DonationClaim.objects.all().select_related(*_DONATION_RELATED)
        admin_qs = _is_scoped_admin_qs(user, base_qs)
        if admin_qs is not None:
            return admin_qs
        return base_qs.filter(Q(claimer=user) | Q(book__seller=user))

    def perform_update(self, serializer):
        with transaction.atomic():
            # Lock parent Book first (consistent lock order: Book -> DonationClaim) to prevent InnoDB deadlocks
            book = Book.objects.select_for_update().get(pk=serializer.instance.book_id)
            locked_claim = DonationClaim.objects.select_for_update().get(pk=serializer.instance.pk)
            prev_status = locked_claim.status
            new_status = serializer.validated_data.get('status', prev_status)

            if new_status != prev_status and prev_status in ('rejected', 'completed'):
                raise ValidationError({'status': f"This donation claim has already been {prev_status}."})

            if new_status == 'approved' and prev_status != 'approved':
                if book.status != 'Available':
                    raise ValidationError({'status': 'This donated book has already been claimed or reserved.'})
                book.status = 'Reserved'
                book.save(update_fields=['status', 'updated_at'])
                # Automatically reject competing pending claims for the same donated book
                DonationClaim.objects.filter(
                    book=book, status='pending'
                ).exclude(pk=locked_claim.pk).update(status='rejected')

            elif new_status == 'rejected' and prev_status == 'approved':
                if book.status == 'Reserved':
                    book.status = 'Available'
                    book.save(update_fields=['status', 'updated_at'])

            elif new_status == 'completed' and prev_status != 'completed':
                if book.status not in ('Available', 'Reserved'):
                    raise ValidationError({'status': 'This donation has already been finalized.'})
                book.status = 'Donated'
                book.save(update_fields=['status', 'updated_at'])
                DonationClaim.objects.filter(
                    book=book, status='pending'
                ).exclude(pk=locked_claim.pk).update(status='rejected')

            instance = serializer.save()

            if new_status != prev_status:
                if instance.claimer and instance.claimer_id != self.request.user.id:
                    push_notification(
                        recipient=instance.claimer,
                        title=f"Donation Claim {instance.status.title()}",
                        message=f"Your claim for '{book.title}' is now {instance.status}.",
                        notification_type='DONATION_UPDATE',
                        link='/donate.html'
                    )
                if book.seller and book.seller_id != self.request.user.id:
                    push_notification(
                        recipient=book.seller,
                        title=f"Donation {instance.status.title()}",
                        message=f"Donation claim for '{book.title}' was updated to {instance.status}.",
                        notification_type='DONATION_UPDATE',
                        link='/donate.html'
                    )

            from apps.analytics.models import log_activity
            log_activity(
                request=self.request,
                user=self.request.user,
                action='DONATION_STATUS',
                title=f"Donation claim {instance.status.upper()} for: {book.title}",
                details={
                    'claim_id': instance.id,
                    'status': instance.status,
                    'book_title': book.title
                }
            )

    def perform_destroy(self, instance):
        if instance.status != 'pending':
            raise PermissionDenied("Only pending donation claims can be deleted.")
        super().perform_destroy(instance)
