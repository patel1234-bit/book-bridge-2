import logging
from django.conf import settings
from django.core.mail import send_mail
from django.utils.html import strip_tags
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions, status
from rest_framework.throttling import ScopedRateThrottle

logger = logging.getLogger(__name__)


class PublicDocsView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({
            'name': 'BookBridge 2.0 Developer API',
            'version': 'v1',
            'documentation_url': '/api/v1/public/docs/',
            'supported_authentication': ['Bearer JWT'],
            'webhooks_enabled': True
        })


class ContactInquiryView(APIView):
    """
    POST /api/contact or /api/contact/
    Validates, logs, and optionally emails contact/support inquiries from users and visitors.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        name = strip_tags(str(request.data.get('name') or '')).strip()[:120]
        email = str(request.data.get('email') or '').strip().lower()[:254]
        subject = strip_tags(str(request.data.get('subject') or 'General Inquiry')).strip()[:150]
        message = strip_tags(str(request.data.get('message') or '')).strip()[:2000]

        if not name or not email or '@' not in email or not message:
            return Response(
                {'error': 'Valid name, email address, and message are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from apps.analytics.models import log_activity
        user = request.user if getattr(request, 'user', None) and request.user.is_authenticated else None
        log_activity(
            request=request,
            user=user,
            action='REGISTER',
            title=f"Contact inquiry from {name} ({email}): {subject}"[:250],
            details={'sub_action': 'CONTACT_INQUIRY', 'name': name, 'email': email, 'subject': subject, 'message': message[:500]}
        )

        # Forward to support inbox when email backend is configured
        try:
            support_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'bookbridgee@gmail.com')
            send_mail(
                subject=f"[BookBridge Contact] {subject}",
                message=f"From: {name} <{email}>\n\n{message}",
                from_email=support_email,
                recipient_list=['bookbridgee@gmail.com'],
                fail_silently=True,
            )
        except Exception as exc:
            logger.warning("Failed forwarding contact inquiry email: %s", exc)

        return Response({
            'status': 'SUBMITTED',
            'message': 'Thank you! Your inquiry has been received by the BookBridge support team.'
        }, status=status.HTTP_201_CREATED)
