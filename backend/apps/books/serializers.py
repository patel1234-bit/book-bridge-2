import io
import os
from PIL import Image, ImageOps
from django.core.files.uploadedfile import InMemoryUploadedFile
from rest_framework import serializers
from .models import Book, Wishlist
from apps.users.serializers import PublicUserSerializer


class BookSerializer(serializers.ModelSerializer):
    seller_name = serializers.SerializerMethodField()
    seller_details = PublicUserSerializer(source='seller', read_only=True)
    seller_id = serializers.ReadOnlyField(source='seller.id')
    cover_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = [
            'id', 'seller', 'seller_id', 'seller_name', 'seller_details',
            'title', 'author', 'isbn', 'gtu_code', 'branch', 'semester',
            'edition', 'resource_type', 'genre', 'subject', 'condition',
            'language', 'mode', 'price', 'original_price', 'rating',
            'exchange_for', 'description', 'location', 'cover_url',
            'cover_image', 'cover_image_url', 'pdf_url', 'pdf_file', 'status', 'views_count',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'seller', 'seller_id', 'seller_name', 'seller_details', 'views_count', 'created_at', 'updated_at']

    def get_seller_name(self, obj):
        if obj.seller:
            from django.utils.html import strip_tags
            clean_name = strip_tags(obj.seller.full_name or '').strip()
            return clean_name or 'Student Seller'
        return 'Anonymous Seller'

    def get_cover_image_url(self, obj):
        if obj.cover_image:
            try:
                request = self.context.get('request')
                if request:
                    return request.build_absolute_uri(obj.cover_image.url)
                return obj.cover_image.url
            except Exception:
                return obj.cover_image.url if hasattr(obj.cover_image, 'url') else None
        return obj.cover_url or None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Guarantee cover, cover_url, and cover_image resolve to the accessible URL
        cover_val = self.get_cover_image_url(instance)
        if cover_val:
            data['cover_image'] = cover_val
            data['cover_url'] = cover_val
            data['cover'] = cover_val
        elif instance.cover_url:
            data['cover_url'] = instance.cover_url
            data['cover'] = instance.cover_url

        from django.utils.html import strip_tags
        data['isUserListed'] = True
        seller_obj = instance.seller
        if seller_obj:
            seller_name = seller_obj.full_name or 'Student Seller'
            clean_name = strip_tags(seller_name).strip() or 'Student Seller'
            data['seller'] = {
                'id': seller_obj.id,
                'name': clean_name,
                'branch': instance.branch or 'CE'
            }

        # Sanitize all string fields so stored XSS payloads can NEVER be sent down to clients
        for field in ['title', 'author', 'description', 'exchange_for', 'location', 'subject', 'genre', 'condition', 'edition', 'seller_name']:
            if field in data and isinstance(data[field], str):
                cleaned = strip_tags(data[field]).strip()
                data[field] = cleaned if cleaned else ('Textbook' if field in ('title', 'author') else '')
        return data


class BookCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Book
        fields = [
            'id', 'title', 'author', 'isbn', 'gtu_code', 'branch', 'semester',
            'edition', 'resource_type', 'genre', 'subject', 'condition',
            'language', 'mode', 'price', 'original_price',
            'exchange_for', 'description', 'location', 'cover_url',
            'cover_image', 'pdf_url', 'pdf_file', 'status'
        ]
        read_only_fields = ['id']


    def validate_title(self, value):
        from django.utils.html import strip_tags
        cleaned = strip_tags(value).strip()
        if not cleaned:
            raise serializers.ValidationError("Title cannot contain raw HTML/script tags.")
        return cleaned

    def validate_author(self, value):
        from django.utils.html import strip_tags
        cleaned = strip_tags(value).strip()
        if not cleaned:
            raise serializers.ValidationError("Author cannot contain raw HTML/script tags.")
        return cleaned

    def validate_description(self, value):
        from django.utils.html import strip_tags
        return strip_tags(value).strip() if value else ''

    def validate_exchange_for(self, value):
        from django.utils.html import strip_tags
        return strip_tags(value).strip() if value else ''

    def validate_location(self, value):
        from django.utils.html import strip_tags
        return strip_tags(value).strip() if value else ''

    def validate_price(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Price cannot be negative.")
        return value

    def validate_original_price(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Original MRP cannot be negative.")
        return value

    def validate_semester(self, value):
        if value is not None and (value < 1 or value > 12):
            raise serializers.ValidationError("Semester must be between 1 and 12.")
        return value

    def validate_status(self, value):
        allowed = {'Available', 'Reserved', 'Sold', 'Exchanged', 'Donated'}
        if value not in allowed:
            raise serializers.ValidationError(f"Invalid book status. Allowed: {sorted(list(allowed))}")
        return value

    def validate_mode(self, value):
        allowed = {'sell', 'exchange', 'donate'}
        if value not in allowed:
            raise serializers.ValidationError("Mode must be 'sell', 'exchange', or 'donate'.")
        return value

    def validate(self, attrs):
        mode = attrs.get('mode', self.instance.mode if self.instance else 'sell')
        price = attrs.get('price', self.instance.price if self.instance else 0)
        original_price = attrs.get('original_price', self.instance.original_price if self.instance else None)

        if mode in ('donate', 'exchange'):
            if price is not None and float(price) > 0:
                raise serializers.ValidationError({'price': f"Books listed for {mode} must have price 0."})
            attrs['price'] = 0
        elif mode == 'sell' and self.instance is None:
            if price is None or float(price) <= 0:
                raise serializers.ValidationError({'price': "Books for sale must have a price greater than ₹0."})

        if original_price is not None and price is not None and float(original_price) > 0 and float(price) > float(original_price):
            raise serializers.ValidationError({'price': "Selling price cannot exceed the original MRP."})

        # Protect active reservations / completed deals from manual status tampering by non-admins
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        is_admin = bool(
            user and (
                user.is_staff or user.is_superuser or
                getattr(user, 'role', '').upper() in ('SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPT_ADMIN', 'ADMIN')
            )
        )
        if self.instance is None:
            # New listings always start Available
            attrs['status'] = 'Available'
        elif 'status' in attrs and attrs['status'] != self.instance.status and not is_admin:
            if self.instance.status in ('Reserved', 'Sold', 'Exchanged', 'Donated') and attrs['status'] == 'Available':
                from apps.payments.models import Order
                has_active_order = Order.objects.filter(
                    book=self.instance, payment_status__in=('PENDING', 'PAID')
                ).exists()
                if has_active_order:
                    raise serializers.ValidationError({'status': 'Cannot reset status while an active order or payment exists.'})

        return attrs

    def validate_cover_image(self, value):
        if value:
            # 1. Size check (max 10MB)
            max_size = 10 * 1024 * 1024
            if value.size > max_size:
                raise serializers.ValidationError("Image size is too large. Please choose an image smaller than 10MB.")

            # 2. Extension check
            ext = os.path.splitext(value.name)[1].lower().lstrip('.')
            allowed_exts = ['jpg', 'jpeg', 'png', 'webp', 'jfif']
            if ext not in allowed_exts:
                raise serializers.ValidationError("Please select a valid book image (JPG, PNG, or WebP).")

            # 3. Real image validation & optimization with Pillow
            try:
                img = Image.open(value)
                img.verify()

                # Reopen after verify to process
                value.seek(0)
                img = Image.open(value)
                img = ImageOps.exif_transpose(img)

                # Resize if larger than 1600px
                max_dim = 1600
                if img.width > max_dim or img.height > max_dim:
                    img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

                output = io.BytesIO()
                format_name = 'JPEG'
                content_type = 'image/jpeg'
                file_ext = 'jpg'

                if img.format == 'PNG' and ('A' in img.getbands() or img.mode in ('RGBA', 'LA')):
                    format_name = 'PNG'
                    content_type = 'image/png'
                    file_ext = 'png'
                    img.save(output, format=format_name, optimize=True)
                elif img.format == 'WEBP':
                    format_name = 'WEBP'
                    content_type = 'image/webp'
                    file_ext = 'webp'
                    img.save(output, format=format_name, quality=85, optimize=True)
                else:
                    if img.mode != 'RGB':
                        img = img.convert('RGB')
                    img.save(output, format='JPEG', quality=85, optimize=True)

                output.seek(0)
                import uuid
                safe_uuid = uuid.uuid4().hex
                new_filename = f"book_{safe_uuid}.{file_ext}"

                value = InMemoryUploadedFile(
                    output,
                    'cover_image',
                    new_filename,
                    content_type,
                    output.getbuffer().nbytes,
                    None
                )
            except serializers.ValidationError:
                raise
            except Exception:
                raise serializers.ValidationError("Please select a valid, uncorrupted book image.")

        return value

    def validate_pdf_file(self, value):
        if value:
            max_size = 15 * 1024 * 1024  # 15MB
            if value.size > max_size:
                raise serializers.ValidationError("PDF file size cannot exceed 15MB.")
            ext = value.name.split('.')[-1].lower() if '.' in value.name else ''
            if ext not in ['pdf']:
                raise serializers.ValidationError("Document must be a valid PDF file.")
            try:
                header = value.read(5)
                value.seek(0)
                if header != b'%PDF-':
                    raise serializers.ValidationError("File content is not a valid PDF document.")
            except serializers.ValidationError:
                raise
            except Exception:
                raise serializers.ValidationError("Unable to read uploaded PDF file.")
        return value


class WishlistSerializer(serializers.ModelSerializer):
    book_details = BookSerializer(source='book', read_only=True)

    class Meta:
        model = Wishlist
        fields = ('id', 'user', 'book', 'book_details', 'created_at')
        read_only_fields = ('id', 'user', 'created_at')

