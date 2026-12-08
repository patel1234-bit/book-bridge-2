import os
from getpass import getpass
from django.core.management.base import BaseCommand, CommandError
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from apps.users.models import User


class Command(BaseCommand):
    help = 'Resets or creates a superadmin user using an explicitly provided password or SUPERADMIN_PASSWORD env var.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--email',
            type=str,
            required=True,
            help='Superadmin email address'
        )
        parser.add_argument(
            '--password',
            type=str,
            default=None,
            help='Superadmin password (falls back to SUPERADMIN_PASSWORD env var or interactive prompt)'
        )
        parser.add_argument(
            '--name',
            type=str,
            default='Super Administrator',
            help='Superadmin full name'
        )

    def handle(self, *args, **options):
        email = options['email'].strip().lower()
        name = options['name'].strip()
        password = options['password'] or os.environ.get('SUPERADMIN_PASSWORD')
        if not password:
            password = getpass('Enter new Superadmin password: ')
        if not password:
            raise CommandError('A non-empty password is required.')

        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                'full_name': name,
                'role': 'SUPER_ADMIN',
                'is_staff': True,
                'is_superuser': True,
                'is_active': True,
            }
        )

        try:
            validate_password(password, user=user)
        except ValidationError as exc:
            raise CommandError('; '.join(exc.messages))

        user.full_name = name
        user.role = 'SUPER_ADMIN'
        user.is_staff = True
        user.is_superuser = True
        user.is_active = True
        user.set_password(password)
        user.save()

        action = "Created" if created else "Updated"
        self.stdout.write(self.style.SUCCESS(
            f"Successfully {action} superadmin {user.email} (role={user.role}, active={user.is_active})."
        ))
