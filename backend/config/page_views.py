import os
from django.conf import settings
from django.http import HttpResponse, Http404, JsonResponse


def _get_root_dir():
    base = settings.BASE_DIR
    if os.path.basename(str(base)) == 'backend':
        return os.path.dirname(str(base))
    return str(base)


def serve_html_page(filename):
    def view(request):
        root_dir = _get_root_dir()
        file_path = os.path.join(root_dir, filename)
        if os.path.exists(file_path):
            with open(file_path, 'r', encoding='utf-8') as f:
                response = HttpResponse(f.read(), content_type='text/html; charset=utf-8')
                response['Cache-Control'] = 'no-cache, must-revalidate'
                return response
        raise Http404("Page not found.")
    return view


def statistics_api(request):
    """
    Returns real-time platform statistics computed purely from Django ORM database records with caching.
    No fake or hardcoded baseline numbers. Never caches empty fallback values on DB errors.
    """
    from django.core.cache import cache
    cache_key = 'bookbridge_public_platform_statistics'
    cached = cache.get(cache_key)
    if cached:
        return JsonResponse(cached)

    try:
        from apps.books.views import compute_platform_statistics
        payload = compute_platform_statistics()
        cache.set(cache_key, payload, timeout=30)
        return JsonResponse(payload)
    except Exception:
        return JsonResponse({
            'active_students': 0,
            'books_listed': 0,
            'successful_exchanges': 0,
            'books_donated': 0,
            'completed_donations': 0,
            'saved': 0,
            'students': 0,
            'books': 0,
            'exchanges': 0,
            'donated': 0,
        })

