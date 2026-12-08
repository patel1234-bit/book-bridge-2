from rest_framework import viewsets
from .models import College, Department, Course
from .serializers import CollegeSerializer, DepartmentSerializer, CourseSerializer
from .permissions import IsAdminOrReadOnly


class CollegeViewSet(viewsets.ModelViewSet):
    queryset = College.objects.prefetch_related('domains', 'branding').all()
    serializer_class = CollegeSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ['city', 'state', 'code', 'is_active']
    search_fields = ['name', 'code', 'city']

    def get_queryset(self):
        qs = super().get_queryset()
        user = getattr(self.request, 'user', None)
        is_admin = bool(
            user and user.is_authenticated and (
                user.is_staff or user.is_superuser or
                getattr(user, 'role', '').upper() in ('SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPT_ADMIN', 'ADMIN')
            )
        )
        if not is_admin:
            qs = qs.filter(is_active=True)
        return qs


class DepartmentViewSet(viewsets.ModelViewSet):
    queryset = Department.objects.select_related('college').all()
    serializer_class = DepartmentSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ['college', 'code']
    search_fields = ['name', 'code']


class CourseViewSet(viewsets.ModelViewSet):
    queryset = Course.objects.select_related('department', 'department__college').all()
    serializer_class = CourseSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ['department', 'semester', 'code']
    search_fields = ['name', 'code']
