from django.conf import settings
from django.shortcuts import render

from vehiclecount.counter import VideoNotFound, count_vehicles

# The sample video lives next to manage.py; resolve it from the project, not the
# directory the server happened to be started from.
VIDEO_PATH = settings.BASE_DIR / 'video.mp4'


def homepage(request):
    return render(request, "homepage.html")


def countpage2(request):
    return render(request, "countpage2.html")


def _count_and_render(request, show_window):
    try:
        result = count_vehicles(VIDEO_PATH, show_window=show_window)
    except VideoNotFound as err:
        return render(request, 'countpage2.html', {'error': str(err)}, status=404)
    return render(request, 'countpage2.html', {'q': result.total, 'by_kind': result.by_kind, 'method': result.method})


def countpagecheck(request):
    """Play the sample video full screen on this machine with live counting
    (ESC stops early), then show the total."""
    return _count_and_render(request, show_window=settings.VEHICLECOUNT_SHOW_WINDOW)


def video(request):
    """Count the sample video without opening a window and show the total."""
    return _count_and_render(request, show_window=False)
