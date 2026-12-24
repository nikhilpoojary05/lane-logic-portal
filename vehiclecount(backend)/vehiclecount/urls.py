
from django.conf import settings
from django.urls import path, re_path
from django.views.static import serve

from . import footage, views

urlpatterns = [
    path('', views.homepage, name='homepage'),
    path('countpage2', views.countpage2, name='countpage2'),
    path('video/', views.video, name='video'),
    path('countpagecheck', views.countpagecheck, name='countpagecheck'),
    path('footage/', footage.upload, name='footage'),
    path('footage/<str:job_id>/', footage.page, name='footage_page'),
    path('footage/<str:job_id>/start', footage.start, name='footage_start'),
    path('footage/<str:job_id>/stop', footage.stop, name='footage_stop'),
    path('footage/<str:job_id>/progress', footage.progress, name='footage_progress'),
    path('footage/<str:job_id>/picture', footage.picture, name='footage_picture'),
    # runserver stops serving static files when DEBUG is off; this local app
    # only has one image, so serve the folder directly.
    re_path(r'^static/(?P<path>.*)$', serve, {'document_root': settings.BASE_DIR / 'vehiclecount' / 'static'}),
]
