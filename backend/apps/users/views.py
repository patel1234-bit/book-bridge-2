import logging
from django.conf import settings
from django.core.mail import send_mail
from django.db import IntegrityError
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
logger = logging.getLogger(__name__)
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from django.contrib.auth import authenticate


class ThrottledTokenObtainPairView(TokenObtainPairView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

from .models import User
from .serializers import UserSerializer, RegisterSerializer, PublicUserSerializer
from .permissions import IsBookBridgeeAdmin
from apps.books.models import Book
from apps.exchange.models import ExchangeProposal
from apps.donations.models import DonationClaim


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = (permissions.AllowAny,)
    serializer_class = RegisterSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user = serializer.save()
        except IntegrityError:
            return Response(
                {'email': ['A user with this email or enrollment number already exists.']},
                status=status.HTTP_400_BAD_REQUEST
            )

        from apps.analytics.models import log_activity
        log_activity(
            request=request,
            user=user,
            action='REGISTER',
            title=f"New student registration: {user.full_name or user.email}",
            details={'email': user.email, 'role': user.role}
        )

        refresh = RefreshToken.for_user(user)
        user_data = UserSerializer(user, context={'request': request}).data
        return Response({
            'token': str(refresh.access_token),
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': user_data
        }, status=status.HTTP_201_CREATED)


class CustomLoginView(APIView):
    permission_classes = (permissions.AllowAny,)
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        email = request.data.get('email', '').strip()
        password = request.data.get('password', '')

        if not email or not password:
            return Response({'error': 'Email and password are required.'}, status=status.HTTP_400_BAD_REQUEST)

        # Robust case-insensitive user lookup and authentication
        user = None
        try:
            u = User.objects.filter(email__iexact=email).first()
            if u and u.check_password(password):
                user = u
        except Exception:
            user = None

        if user is None:
            user = authenticate(request, email=email, password=password)
        if user is None:
            user = authenticate(request, username=email, password=password)

        if user is None:
            return Response({'error': 'Invalid email or password. Please check your credentials.'}, status=status.HTTP_401_UNAUTHORIZED)

        if not user.is_active:
            return Response({'error': 'Account is inactive. Please contact support.'}, status=status.HTTP_403_FORBIDDEN)

        from apps.analytics.models import log_activity
        log_activity(
            request=request,
            user=user,
            action='LOGIN',
            title=f"Student login: {user.full_name or user.email}",
            details={'email': user.email}
        )

        refresh = RefreshToken.for_user(user)
        return Response({
            'token': str(refresh.access_token),
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': UserSerializer(user, context={'request': request}).data
        }, status=status.HTTP_200_OK)


class UserProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters
from .serializers import UserSerializer, RegisterSerializer, PublicUserSerializer, UserAdminSerializer, UserAdminDetailSerializer
from apps.colleges.models import College, Department, Course
from apps.analytics.models import ActivityLog


class UserListView(generics.ListCreateAPIView):
    """Admin-only endpoint to list and search registered users (scoped for tenant admins)."""
    serializer_class = UserAdminSerializer
    permission_classes = [permissions.IsAuthenticated, IsBookBridgeeAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['role', 'is_active', 'is_college_verified', 'college', 'department']
    search_fields = ['full_name', 'email', 'enrollment_number', 'phone_number']
    ordering_fields = ['date_joined', 'full_name', 'email', 'role', 'last_login']

    def get_queryset(self):
        actor = self.request.user
        qs = User.objects.all().select_related('college', 'department').order_by('-date_joined')
        is_super = actor.is_superuser or getattr(actor, 'role', '').upper() == 'SUPER_ADMIN'
        if not is_super:
            if actor.college_id:
                qs = qs.filter(college_id=actor.college_id)
            if getattr(actor, 'role', '').upper() == 'DEPT_ADMIN' and actor.department_id:
                qs = qs.filter(department_id=actor.department_id)
        return qs

    def perform_create(self, serializer):
        user = serializer.save()
        from apps.analytics.models import log_activity
        log_activity(
            request=self.request,
            user=self.request.user,
            action='REGISTER',
            title=f"Admin created user: {user.full_name or user.email}",
            details={'created_user_id': str(user.id), 'email': user.email, 'role': user.role}
        )


class UserAdminDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Admin-only endpoint to retrieve details, update, or deactivate a specific user."""
    permission_classes = [permissions.IsAuthenticated, IsBookBridgeeAdmin]

    def get_queryset(self):
        actor = self.request.user
        qs = User.objects.all().select_related('college', 'department')
        is_super = actor.is_superuser or getattr(actor, 'role', '').upper() == 'SUPER_ADMIN'
        if not is_super:
            qs = qs.exclude(is_superuser=True).exclude(role='SUPER_ADMIN')
            if actor.college_id:
                qs = qs.filter(college_id=actor.college_id)
            if getattr(actor, 'role', '').upper() == 'DEPT_ADMIN' and actor.department_id:
                qs = qs.filter(department_id=actor.department_id)
        return qs

    def get_serializer_class(self):
        if self.request.method in ('GET',):
            return UserAdminDetailSerializer
        return UserAdminSerializer

    def perform_update(self, serializer):
        prev_user = self.get_object()
        prev_role = prev_user.role
        prev_active = prev_user.is_active

        updated_user = serializer.save()

        from apps.analytics.models import log_activity
        # Log role changes
        if prev_role != updated_user.role:
            log_activity(
                request=self.request,
                user=self.request.user,
                action='REGISTER',
                title=f"Admin updated role for {updated_user.email}: {prev_role} -> {updated_user.role}",
                details={'target_user': str(updated_user.id), 'old_role': prev_role, 'new_role': updated_user.role}
            )
        # Log activation / deactivation
        if prev_active != updated_user.is_active:
            action_desc = "activated" if updated_user.is_active else "deactivated"
            log_activity(
                request=self.request,
                user=self.request.user,
                action='LOGIN' if updated_user.is_active else 'LOGOUT',
                title=f"Admin {action_desc} account: {updated_user.email}",
                details={'target_user': str(updated_user.id), 'is_active': updated_user.is_active}
            )

    def perform_destroy(self, instance):
        actor = self.request.user
        is_super = actor.is_superuser or getattr(actor, 'role', '').upper() == 'SUPER_ADMIN'
        if not is_super:
            raise permissions.exceptions.PermissionDenied("Only Super Administrators can delete user accounts.")
        if instance.id == actor.id:
            raise permissions.exceptions.PermissionDenied("You cannot delete your own active administrator account.")

        from apps.analytics.models import log_activity
        log_activity(
            request=self.request,
            user=actor,
            action='LOGOUT',
            title=f"Admin deleted user account: {instance.full_name or instance.email}",
            details={'deleted_email': instance.email, 'deleted_id': str(instance.id)}
        )
        instance.delete()


class AdminStatsView(APIView):
    """Admin-only endpoint returning accurate platform statistics and analytics."""
    permission_classes = [permissions.IsAuthenticated, IsBookBridgeeAdmin]

    def get(self, request):
        from django.db.models import Count, Q

        user_stats = User.objects.aggregate(
            total_users=Count('id'),
            active_users=Count('id', filter=Q(is_active=True)),
            inactive_users=Count('id', filter=Q(is_active=False)),
            student_users=Count('id', filter=Q(role__iexact='STUDENT')),
            faculty_users=Count('id', filter=Q(role__iexact='FACULTY')),
            admin_users=Count('id', filter=Q(role__in=['SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPT_ADMIN', 'ADMIN'])),
        )

        book_stats = Book.objects.aggregate(
            total_books=Count('id'),
            available_books=Count('id', filter=Q(status='Available')),
            sold_books=Count('id', filter=Q(status__iexact='Sold')),
            exchanged_books=Count('id', filter=Q(status__iexact='Exchanged')),
            donated_books=Count('id', filter=Q(status__iexact='Donated')),
        )

        swap_stats = ExchangeProposal.objects.aggregate(
            active_swaps=Count('id', filter=Q(status='pending')),
            completed_swaps=Count('id', filter=Q(status='completed')),
        )

        donation_stats = DonationClaim.objects.aggregate(
            total_claims=Count('id'),
            approved_donations=Count('id', filter=Q(status__in=['approved', 'completed'])),
        )

        total_colleges = College.objects.count()
        total_departments = Department.objects.count()
        total_courses = Course.objects.count()

        total_users = user_stats['total_users']
        active_users = user_stats['active_users']
        inactive_users = user_stats['inactive_users']
        student_users = user_stats['student_users']
        faculty_users = user_stats['faculty_users']
        admin_users = user_stats['admin_users']

        total_books = book_stats['total_books']
        available_books = book_stats['available_books']
        sold_books = book_stats['sold_books']
        exchanged_books = book_stats['exchanged_books']
        donated_books = book_stats['donated_books']

        active_swaps = swap_stats['active_swaps']
        completed_swaps = swap_stats['completed_swaps']
        total_claims = donation_stats['total_claims']
        approved_donations = donation_stats['approved_donations']

        # Recent records
        recent_users = list(User.objects.order_by('-date_joined')[:5].values('id', 'full_name', 'email', 'role', 'is_active', 'date_joined'))
        for u in recent_users:
            u['id'] = str(u['id'])
            u['date_joined'] = u['date_joined'].isoformat() if u.get('date_joined') else None

        recent_books = list(Book.objects.select_related('seller').order_by('-created_at')[:5].values(
            'id', 'title', 'author', 'branch', 'price', 'mode', 'status', 'created_at', 'seller__full_name'
        ))
        for b in recent_books:
            b['created_at'] = b['created_at'].isoformat() if b.get('created_at') else None

        recent_exchanges = list(ExchangeProposal.objects.select_related('target_book', 'proposer').order_by('-created_at')[:5].values(
            'id', 'status', 'created_at', 'target_book__title', 'proposer__full_name'
        ))
        for ex in recent_exchanges:
            ex['id'] = str(ex.get('id', ''))
            ex['created_at'] = ex['created_at'].isoformat() if ex.get('created_at') else None

        recent_donations = list(DonationClaim.objects.select_related('book', 'claimer').order_by('-created_at')[:5].values(
            'id', 'status', 'created_at', 'book__title', 'claimer__full_name'
        ))
        for d in recent_donations:
            d['created_at'] = d['created_at'].isoformat() if d.get('created_at') else None

        recent_activity = list(ActivityLog.objects.order_by('-created_at')[:10].values(
            'id', 'action', 'title', 'user_email', 'user_name', 'created_at', 'ip_address'
        ))
        for a in recent_activity:
            a['id'] = str(a.get('id', ''))
            a['created_at'] = a['created_at'].isoformat() if a.get('created_at') else None

        # Department distribution of books
        from django.db.models import Count
        dept_counts = list(Book.objects.values('branch').annotate(count=Count('id')).order_by('-count')[:8])
        # Listing type breakdown
        mode_counts = list(Book.objects.values('mode').annotate(count=Count('id')).order_by('-count'))

        return Response({
            'totalUsers': total_users,
            'activeUsers': active_users,
            'inactiveUsers': inactive_users,
            'studentUsers': student_users,
            'facultyUsers': faculty_users,
            'adminUsers': admin_users,
            'totalListings': total_books,
            'totalBooks': total_books,
            'availableListings': available_books,
            'availableBooks': available_books,
            'soldBooks': sold_books,
            'exchangedBooks': exchanged_books,
            'donatedBooks': donated_books,
            'activeSwaps': active_swaps,
            'completedSwaps': completed_swaps,
            'freeDonations': total_claims,
            'approvedDonations': approved_donations,
            'totalColleges': total_colleges,
            'totalDepartments': total_departments,
            'totalCourses': total_courses,
            'totalTransactions': completed_swaps + approved_donations,
            'recentRegistrations': recent_users,
            'recentListings': recent_books,
            'recentExchanges': recent_exchanges,
            'recentDonations': recent_donations,
            'recentActivity': recent_activity,
            'departmentDistribution': dept_counts,
            'listingTypeBreakdown': mode_counts,
        }, status=status.HTTP_200_OK)


ProfileView = UserProfileView


class LogoutView(APIView):
    """
    Secure logout endpoint:
    1. Blacklists the SimpleJWT refresh token server-side if provided.
    2. Logs the logout event for audit trails.
    3. Handles expired or missing tokens gracefully without throwing errors.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_token = request.data.get('refresh') or request.data.get('refresh_token')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                # Expired, already blacklisted, or malformed token - handled safely
                pass

        if request.user and request.user.is_authenticated:
            try:
                from apps.analytics.models import log_activity
                log_activity(
                    request=request,
                    user=request.user,
                    action='LOGOUT',
                    title=f"User logout: {request.user.full_name or request.user.email}",
                    details={'email': request.user.email}
                )
            except Exception:
                pass

        return Response({'message': 'Logged out successfully'}, status=status.HTTP_200_OK)


from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes, force_str


class ForgotPasswordRequestView(APIView):
    """
    Initiates password recovery.
    Sends reset link via configured email backend (SMTP/console) and returns a uniform success response
    to prevent user account enumeration.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        email = request.data.get('email', '').strip().lower()

        if not email:
            return Response({'error': 'Email address is required.'}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).first()

        # Security: Anti-enumeration uniform response
        success_message = f'If an account exists for {email}, a password reset link has been dispatched.'
        response_data = {
            'status': 'SUCCESS',
            'message': success_message,
            'email': email,
            'verified': True
        }

        if user and user.is_active:
            # Generate cryptographic reset token
            token = default_token_generator.make_token(user)
            uid = urlsafe_base64_encode(force_bytes(str(user.pk)))

            # Prefer explicit canonical frontend origin to prevent Host Header injection
            configured_url = getattr(settings, 'FRONTEND_URL', '') or (
                f"https://{getattr(settings, '_render_host', '')}" if getattr(settings, '_render_host', '') else ''
            )
            host = configured_url.rstrip('/') if configured_url else (
                request.build_absolute_uri('/')[:-1] if hasattr(request, 'build_absolute_uri') else ''
            )
            reset_url = f"{host}/forgot-password.html?token={token}&uid={uid}&email={email}"

            # Dispatch reset email via configured email backend
            try:
                msg_body = (
                    f"Hello {user.full_name or 'Student'},\n\n"
                    f"A password reset request was received for your BookBridge account.\n"
                    f"Click the link below to reset your password:\n\n"
                    f"{reset_url}\n\n"
                    f"If you did not request this, please ignore this email."
                )
                send_mail(
                    subject='Reset Your BookBridge Password',
                    message=msg_body,
                    from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'BookBridge <bookbridgee@gmail.com>'),
                    recipient_list=[user.email],
                    fail_silently=False,
                )
                logger.info("Password reset email successfully dispatched to: %s", user.email)
            except Exception as mail_err:
                logger.error("Failed to dispatch password reset email to %s: %s", user.email, str(mail_err))

        return Response(response_data, status=status.HTTP_200_OK)


class ResetPasswordConfirmView(APIView):
    """
    Confirms password reset using cryptographic uid and token.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        uidb64 = request.data.get('uid') or request.data.get('reset_uid')
        token = request.data.get('token') or request.data.get('reset_token')
        new_password = request.data.get('new_password') or request.data.get('password')
        email = request.data.get('email', '').strip().lower()

        if not new_password:
            return Response({'error': 'New password is required.'}, status=status.HTTP_400_BAD_REQUEST)

        user = None
        if uidb64:
            try:
                raw_uid = force_str(urlsafe_base64_decode(uidb64))
                user = User.objects.filter(pk=raw_uid).first()
            except Exception:
                user = None

        if not user and email:
            user = User.objects.filter(email__iexact=email).first()

        if not user:
            return Response({'error': 'User account not found.'}, status=status.HTTP_400_BAD_REQUEST)

        if not user.is_active:
            return Response({'error': 'This account is inactive. Please contact an administrator.'}, status=status.HTTP_403_FORBIDDEN)

        if not token:
            return Response({'error': 'Cryptographic password reset token is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            if not default_token_generator.check_token(user, token):
                return Response({'error': 'The password reset token is invalid or has expired.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return Response({'error': 'Invalid reset token format.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response({'error': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save(update_fields=['password'])
        return Response({
            'status': 'SUCCESS',
            'message': 'Password has been reset successfully. You can now log in with your new password.'
        }, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    """
    GET /api/auth/me or /api/auth/me/
    Returns authenticated user's ID, email, name, role, and profile details.
    Returns 401 Unauthorized if unauthenticated.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)


class UserRoleUpdateView(APIView):
    """Admin endpoint: PUT /api/admin/users/<pk>/role"""
    permission_classes = [permissions.IsAuthenticated, IsBookBridgeeAdmin]

    def put(self, request, pk):
        actor = request.user
        is_super = actor.is_superuser or getattr(actor, 'role', '').upper() == 'SUPER_ADMIN'
        if not is_super:
            raise permissions.exceptions.PermissionDenied("Only Super Administrators can modify account roles.")

        try:
            target = User.objects.get(pk=pk)
        except (User.DoesNotExist, ValueError):
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

        role = str(request.data.get('role') or '').upper().strip()
        allowed_roles = {'STUDENT', 'FACULTY', 'COLLEGE_ADMIN', 'DEPT_ADMIN', 'SUPER_ADMIN'}
        if role not in allowed_roles:
            return Response({'error': f'Invalid role. Allowed roles: {sorted(list(allowed_roles))}'}, status=status.HTTP_400_BAD_REQUEST)

        target.role = role
        target.save(update_fields=['role'])
        return Response({'success': True, 'user': UserSerializer(target).data}, status=status.HTTP_200_OK)


class UserStatusUpdateView(APIView):
    """Admin endpoint: PUT /api/admin/users/<pk>/status"""
    permission_classes = [permissions.IsAuthenticated, IsBookBridgeeAdmin]

    def put(self, request, pk):
        actor = request.user
        try:
            target = User.objects.get(pk=pk)
        except (User.DoesNotExist, ValueError):
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

        is_super = actor.is_superuser or getattr(actor, 'role', '').upper() == 'SUPER_ADMIN'
        target_is_super = target.is_superuser or getattr(target, 'role', '').upper() == 'SUPER_ADMIN'
        if target_is_super and not is_super:
            return Response({'error': 'Only Super Administrators can modify Super Administrator accounts.'}, status=status.HTTP_403_FORBIDDEN)
        if not is_super and actor.college_id and target.college_id != actor.college_id:
            return Response({'error': 'You can only manage users within your assigned college.'}, status=status.HTTP_403_FORBIDDEN)
        if target.id == actor.id:
            return Response({'error': 'You cannot deactivate your own active administrator account.'}, status=status.HTTP_400_BAD_REQUEST)

        is_active = request.data.get('isActive')
        if is_active is None:
            is_active = request.data.get('is_active')
        if is_active is None:
            return Response({'error': 'isActive flag is required'}, status=status.HTTP_400_BAD_REQUEST)

        target.is_active = bool(is_active)
        target.save(update_fields=['is_active'])
        return Response({'success': True, 'user': UserSerializer(target).data}, status=status.HTTP_200_OK)


class VerifyResetTokenView(APIView):
    """GET /api/auth/verify-reset-token/<token>?uid=<uid>"""
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def get(self, request, token):
        uidb64 = request.query_params.get('uid') or request.query_params.get('reset_uid')
        email = (request.query_params.get('email') or '').strip().lower()
        user = None
        if uidb64:
            try:
                raw_uid = force_str(urlsafe_base64_decode(uidb64))
                user = User.objects.filter(pk=raw_uid, is_active=True).first()
            except Exception:
                user = None
        elif email:
            user = User.objects.filter(email__iexact=email, is_active=True).first()

        if not user or not token:
            return Response({'valid': False, 'error': 'Invalid or missing reset credentials.'}, status=status.HTTP_400_BAD_REQUEST)

        if not default_token_generator.check_token(user, token):
            return Response({'valid': False, 'error': 'Reset token is invalid or has expired.'}, status=status.HTTP_400_BAD_REQUEST)

        return Response({'valid': True}, status=status.HTTP_200_OK)

