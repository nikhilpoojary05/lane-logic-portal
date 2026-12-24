"""Count vehicles in footage people upload: upload -> place the line -> watch.

Each upload is a job, kept in memory: restarting the server forgets them. The
video itself is deleted as soon as it has been counted.
"""
import logging
import os
import secrets
import shutil
import tempfile
import threading
from dataclasses import dataclass, field
from pathlib import Path
from time import time

import cv2
from django.conf import settings
from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.views.decorators.http import require_GET, require_POST

from vehiclecount import counter

logger = logging.getLogger(__name__)

MAX_UPLOAD_MB = 500
VIDEO_TYPES = {'.mp4', '.mov', '.avi', '.mkv', '.webm', '.m4v', '.3gp'}
FORGET_AFTER = 60 * 60      # seconds a job is kept for, unless it is being counted

_jobs = {}
_jobs_lock = threading.Lock()
# One at a time: the model uses the whole processor
_counting = threading.Lock()


@dataclass
class Job:
    name: str
    path: Path
    picture: bytes          # the first frame, then the latest one counted (JPEG)
    frames: int
    fps: float
    state: str = 'ready'    # ready | counting | done | stopped | failed
    total: int = 0
    by_kind: dict = field(default_factory=dict)
    method: str = ''
    frames_done: int = 0
    stopping: bool = False
    touched: float = field(default_factory=time)

    def discard_video(self):
        self.path.unlink(missing_ok=True)


def _forget_old_jobs():
    with _jobs_lock:
        for job_id, job in list(_jobs.items()):
            if job.state != 'counting' and time() - job.touched > FORGET_AFTER:
                job.discard_video()
                del _jobs[job_id]


def _find(job_id):
    try:
        job = _jobs[job_id]
    except KeyError:
        raise Http404('No such footage') from None
    job.touched = time()
    return job


def _jpeg(frame):
    ok, data = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
    return data.tobytes() if ok else b''


def _upload_problem(request):
    """Why this upload can't be taken, checked before any of it is read."""
    try:
        size = int(request.META.get('CONTENT_LENGTH') or 0)
    except ValueError:
        size = 0
    if size > MAX_UPLOAD_MB * 1024 * 1024:
        return f'That video is over {MAX_UPLOAD_MB} MB. Trim it or save it at a lower quality.'
    folder = settings.VEHICLECOUNT_UPLOAD_DIR or tempfile.gettempdir()
    if size > shutil.disk_usage(folder).free - 100 * 1024 * 1024:
        return 'This computer does not have enough free disk space for that video.'
    return None


def upload(request):
    _forget_old_jobs()
    if request.method != 'POST':
        return render(request, 'upload.html', {'max_mb': MAX_UPLOAD_MB})

    def refuse(message):
        return render(request, 'upload.html', {'max_mb': MAX_UPLOAD_MB, 'error': message}, status=400)

    video = request.FILES.get('video')
    if not video:
        return refuse('Choose a video first.')
    suffix = Path(video.name).suffix.lower()
    if suffix not in VIDEO_TYPES:
        return refuse('That is not a video this can read. Use MP4, MOV, AVI, MKV or WebM.')

    handle, path = tempfile.mkstemp(prefix='footage-', suffix=suffix, dir=settings.VEHICLECOUNT_UPLOAD_DIR)
    path = Path(path)
    with os.fdopen(handle, 'wb') as out:
        for chunk in video.chunks():
            out.write(chunk)

    capture = cv2.VideoCapture(str(path))
    ok, frame = capture.read()
    frames, fps = int(capture.get(cv2.CAP_PROP_FRAME_COUNT)), capture.get(cv2.CAP_PROP_FPS)
    capture.release()
    if not ok:
        path.unlink(missing_ok=True)
        return refuse('That video could not be read. It may be damaged; try saving it as MP4.')

    job_id = secrets.token_urlsafe(12)
    with _jobs_lock:
        _jobs[job_id] = Job(Path(video.name).name, path, _jpeg(counter.shrink(frame)), max(frames, 0), fps)
    return redirect('footage_page', job_id)


def limit_uploads(get_response):
    """Middleware: refuse an oversized video before Django starts saving it."""
    def middleware(request):
        if request.method == 'POST' and request.path == '/footage/':
            problem = _upload_problem(request)
            if problem:
                return render(request, 'upload.html', {'max_mb': MAX_UPLOAD_MB, 'error': problem}, status=413)
        return get_response(request)
    return middleware


@require_GET
def page(request, job_id):
    return render(request, 'footage.html', {
        'job': _find(job_id), 'job_id': job_id, 'line': round(counter.SAMPLE_LINE * 100)})


def _count(job, line):
    def on_check(frame, frame_no, counted):
        job.picture = _jpeg(frame)
        job.frames_done, job.total = frame_no + 1, counted.total
        job.by_kind = dict(counted.by_kind.most_common())
        return not job.stopping

    try:
        with _counting:
            result = counter.count_vehicles(job.path, line=line, on_check=on_check)
        job.total, job.by_kind, job.method = result.total, result.by_kind, result.method
        job.state = 'stopped' if job.stopping else 'done'
    except Exception:
        logger.exception('Counting %s failed', job.path)
        job.state = 'failed'
    finally:
        job.touched = time()
        job.discard_video()


@require_POST
def start(request, job_id):
    job = _find(job_id)
    try:
        line = int(request.POST.get('line', ''))
    except ValueError:
        line = 0
    if not 5 <= line <= 95:
        return JsonResponse({'error': 'Place the line on the road first.'}, status=400)
    with _jobs_lock:
        if job.state != 'ready':
            return JsonResponse({'error': 'This footage has already been started.'}, status=409)
        job.state = 'counting'
    threading.Thread(target=_count, args=(job, line / 100), daemon=True).start()
    return JsonResponse({'state': job.state})


@require_POST
def stop(request, job_id):
    _find(job_id).stopping = True
    return JsonResponse({'stopping': True})


@require_GET
def progress(request, job_id):
    job = _find(job_id)
    percent = min(100, round(100 * job.frames_done / job.frames)) if job.frames else None
    return JsonResponse({
        'state': job.state, 'total': job.total, 'by_kind': job.by_kind, 'method': job.method,
        'percent': 100 if job.state == 'done' else percent,
        'seconds': round(job.frames_done / job.fps) if job.fps else None,
    })


@require_GET
def picture(request, job_id):
    return HttpResponse(_find(job_id).picture, content_type='image/jpeg', headers={'Cache-Control': 'no-store'})
