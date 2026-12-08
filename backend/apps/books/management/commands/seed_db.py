from django.core.management.base import BaseCommand
from apps.users.models import User
from apps.books.models import Book

class Command(BaseCommand):
    help = 'Seeds initial demo users (without overwriting existing accounts) and GTU textbooks into the BookBridge database.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--reset-passwords',
            action='store_true',
            help='Reset passwords for existing seeded demo accounts (local development only).'
        )

    def handle(self, *args, **options):
        reset_passwords = options.get('reset_passwords', False)
        self.stdout.write(self.style.SUCCESS('Seeding initial BookBridge data...'))

        demo_accounts = [
            {'email': 'student@rcti.ac.in', 'name': 'Demo Student', 'role': 'STUDENT', 'is_staff': False, 'is_superuser': False, 'pass': 'DemoStudent@2026!'},
        ]
        student_user = None
        for acc in demo_accounts:
            u, created = User.objects.get_or_create(
                email=acc['email'],
                defaults={
                    'full_name': acc['name'],
                    'role': acc['role'],
                    'is_staff': acc['is_staff'],
                    'is_superuser': acc['is_superuser']
                }
            )
            if created or reset_passwords:
                u.set_password(acc['pass'])
                u.is_active = True
                u.full_name = acc['name']
                u.save()
                self.stdout.write(f"Configured account: {u.email}")
            else:
                self.stdout.write(f"Account already exists (preserved): {u.email}")
            if acc['email'] == 'student@rcti.ac.in':
                student_user = u


        # Seed GTU Books
        initial_books = [
            {
                'title': 'Database Management Systems (GTU)',
                'author': 'Atul Prakashan',
                'gtu_code': '3150710',
                'branch': 'CE',
                'semester': 5,
                'condition': 'Like New',
                'mode': 'sell',
                'price': 180.00,
                'original_price': 350.00,
                'subject': 'Database Management',
                'description': 'Comprehensive GTU CE 5th semester DBMS book with past exam solutions.',
                'seller': student_user
            },
            {
                'title': 'Computer Networks & Internet Protocol',
                'author': 'Andrew S. Tanenbaum',
                'gtu_code': '3150711',
                'branch': 'CE',
                'semester': 5,
                'condition': 'Good',
                'mode': 'exchange',
                'price': 0.00,
                'original_price': 650.00,
                'exchange_for': 'Operating System Concepts',
                'subject': 'Computer Networks',
                'description': 'Reference textbook for GTU 5th semester computer networking.',
                'seller': student_user
            },
            {
                'title': 'Object Oriented Programming with C++',
                'author': 'E. Balagurusamy',
                'gtu_code': '3130702',
                'branch': 'CE',
                'semester': 3,
                'condition': 'Good',
                'mode': 'donate',
                'price': 0.00,
                'original_price': 299.00,
                'subject': 'OOP C++',
                'description': 'Free donation textbook for junior diploma/degree engineering students.',
                'seller': student_user
            }
        ]

        for b_data in initial_books:
            b_obj, b_created = Book.objects.get_or_create(
                title=b_data['title'],
                seller=b_data['seller'],
                defaults=b_data
            )
            if b_created:
                self.stdout.write(f"Created book: {b_obj.title}")

        self.stdout.write(self.style.SUCCESS('Successfully seeded BookBridgee database!'))
