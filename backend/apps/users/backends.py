from django.contrib.auth.backends import ModelBackend
from django.db.models import Q
from .models import User


class FlexibleAuthBackend(ModelBackend):
    """
    Authentication backend allowing login via unique verified identifiers:
    1. Full email address (case-insensitive)
    2. Unique student enrollment number (case-insensitive)
    Strictly enforces cryptographic password verification without alias or hardcoded fallbacks.
    """
    def authenticate(self, request, username=None, password=None, **kwargs):
        identifier = username or kwargs.get('email') or kwargs.get('username')
        if not identifier or not password:
            return None

        clean_id = str(identifier).strip()
        if not clean_id:
            return None

        user = User.objects.filter(
            Q(email__iexact=clean_id) | Q(enrollment_number__iexact=clean_id),
            is_active=True
        ).first()

        if user and user.check_password(password) and self.user_can_authenticate(user):
            return user

        return None
