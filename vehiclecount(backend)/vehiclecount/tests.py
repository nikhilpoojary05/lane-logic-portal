"""Run with: python manage.py test   (from the vehiclecount(backend) folder)"""
import os
import shutil
import unittest
import tempfile
from pathlib import Path
from time import sleep
from unittest import mock

import cv2
import numpy as np
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, SimpleTestCase, override_settings

from vehiclecount import counter, detectors, footage, views
from vehiclecount.counter import CountResult
from vehiclecount.detectors import Detection, MovingShapeDetector, YoloxDetector

OLD_LEAKED_KEY = 'd$1)+)l*15#4y5+(sqcd_7rq$*rzp7ld)+qq#dyo4vl^h#)pt('


def write_video(path, frames, size=counter.FRAME_SIZE):
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*'MJPG'), 30, size)
    for frame in frames:
        writer.write(frame)
    writer.release()


def blank():
    return np.zeros((counter.FRAME_SIZE[1], counter.FRAME_SIZE[0], 3), np.uint8)


def moving_boxes(*boxes, frames=60):
    """Still background, then white boxes that each move by their step per frame.
    A box is (x, y, width, height, step)."""
    clip = [blank() for _ in range(30)]  # let the background model settle
    for i in range(frames):
        frame = blank()
        for x, y, w, h, step in boxes:
            top = y + step * i
            cv2.rectangle(frame, (x, top), (x + w, top + h), (255, 255, 255), -1)
        clip.append(frame)
    return clip


class CounterTests(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.tmp = Path(tempfile.mkdtemp())

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)
        super().tearDownClass()

    def count(self, name, frames):
        path = self.tmp / f'{name}.avi'
        write_video(path, frames)
        return counter.count_vehicles(path, detector=MovingShapeDetector()).total

    def test_one_vehicle_crossing_counts_once(self):
        self.assertEqual(self.count('one_car', moving_boxes((400, 60, 100, 70, 8))), 1)

    def test_slow_vehicle_is_not_counted_again_on_every_frame(self):
        # The old counter added one for each frame a box spent near the line
        self.assertEqual(self.count('slow', moving_boxes((400, 180, 100, 70, 3), frames=90)), 1)

    def test_traffic_in_both_directions_is_counted(self):
        frames = moving_boxes((200, 60, 100, 70, 8), (600, 460, 100, 70, -6))
        self.assertEqual(self.count('both_ways', frames), 2)

    def test_vehicles_side_by_side_are_counted_separately(self):
        frames = moving_boxes((300, 60, 100, 70, 8), (440, 60, 100, 70, 8))
        self.assertEqual(self.count('side_by_side', frames), 2)

    def test_vehicle_that_never_reaches_the_line_is_not_counted(self):
        self.assertEqual(self.count('short', moving_boxes((400, 40, 100, 70, 3))), 0)

    def test_something_swaying_on_the_line_is_not_counted(self):
        frames = [blank() for _ in range(30)]
        for i in range(90):
            frame = blank()
            top = counter.LINE_Y - 35 + (i % 9) - 4
            cv2.rectangle(frame, (400, top), (500, top + 70), (255, 255, 255), -1)
            frames.append(frame)
        self.assertEqual(self.count('swaying', frames), 0)

    def test_objects_smaller_than_a_vehicle_are_ignored(self):
        self.assertEqual(self.count('small', moving_boxes((400, 60, 10, 10, 8))), 0)

    def test_escape_stops_the_playback_window_early(self):
        path = self.tmp / 'window.avi'
        write_video(path, moving_boxes((400, 60, 100, 70, 8)))
        with mock.patch.multiple(cv2, namedWindow=mock.DEFAULT, setWindowProperty=mock.DEFAULT,
                                 imshow=mock.DEFAULT, destroyAllWindows=mock.DEFAULT,
                                 waitKey=mock.Mock(side_effect=[-1, -1, counter.ESC_KEY])) as window:
            result = counter.count_vehicles(path, show_window=True, detector=MovingShapeDetector())
        self.assertEqual(result.total, 0)
        self.assertEqual(window['imshow'].call_count, 3)
        window['destroyAllWindows'].assert_called_once()

    def test_video_with_no_traffic_returns_zero(self):
        # The old view raised NameError here: no_of_cars was only set inside the loop
        self.assertEqual(self.count('empty', [blank() for _ in range(40)]), 0)

    def test_missing_video_raises_video_not_found(self):
        with self.assertRaises(counter.VideoNotFound):
            counter.count_vehicles(self.tmp / 'nope.mp4')

    def test_playing_in_the_window_gives_the_same_count(self):
        path = self.tmp / 'same.avi'
        write_video(path, moving_boxes((200, 60, 100, 70, 8), (600, 460, 100, 70, -6)))
        for every_n_frames in (1, 6):
            totals, frames_checked = [], []
            for show_window in (False, True):
                detector = BrightBoxDetector(every_n_frames)
                with mock.patch.multiple(cv2, namedWindow=mock.DEFAULT, setWindowProperty=mock.DEFAULT,
                                         imshow=mock.DEFAULT, destroyAllWindows=mock.DEFAULT,
                                         waitKey=mock.Mock(return_value=-1)) as window:
                    totals.append(counter.count_vehicles(path, show_window, detector).total)
                frames_checked.append(detector.checks)
            self.assertEqual(totals, [2, 2])
            self.assertEqual(frames_checked[0], frames_checked[1])
            self.assertEqual(window['imshow'].call_count, 90)  # every frame is shown

    def test_kinds_are_totalled_by_the_best_supported_guess(self):
        counted = counter.VehicleCounter(BrightBoxDetector(6))
        for step, (kind, score) in enumerate([('car', .4), ('lorry', .9), ('lorry', .8), ('car', .5)]):
            counted.update([Detection(400, 250 + step * 30, 80, 60, kind, score)])
        self.assertEqual((counted.total, dict(counted.by_kind)), (1, {'lorry': 1}))


class BrightBoxDetector:
    """Stands in for the trained model: every white box is a car."""
    name, min_sightings, max_missed, reach, speed_smoothing = 'test', 2, 2, 1.0, 0.3

    def __init__(self, every_n_frames):
        self.every_n_frames, self.checks = every_n_frames, 0

    def find(self, frame):
        self.checks += 1
        mask = cv2.inRange(frame, (128, 128, 128), (255, 255, 255))
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        return [Detection(*cv2.boundingRect(contour), 'car') for contour in contours]


class OtherFootageTests(SimpleTestCase):
    def test_the_picture_keeps_its_shape(self):
        for size, small in (((1080, 1920), (540, 960)), ((1920, 1080), (960, 540)), ((720, 960), (720, 960))):
            height, width = counter.shrink(np.zeros((size[1], size[0], 3), np.uint8)).shape[:2]
            self.assertEqual((width, height), small)

    def test_checks_keep_the_same_pace_at_other_frame_rates(self):
        model, movement = BrightBoxDetector(6), BrightBoxDetector(1)
        paces = [counter.frames_between_checks(model, fps) for fps in (30, 29.97, 60, 25, 0, 1000)]
        self.assertEqual(paces, [6, 6, 12, 5, 6, 6])
        self.assertEqual(counter.frames_between_checks(movement, 60), 1)

    def test_only_vehicles_that_reach_the_chosen_line_count(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'half.avi'
            write_video(path, moving_boxes((400, 40, 100, 70, 3)))  # stops around y=250 of 540
            totals = [counter.count_vehicles(path, detector=BrightBoxDetector(6), line=line).total for line in (.3, .8)]
        self.assertEqual(totals, [1, 0])


class UploadTests(SimpleTestCase):
    def setUp(self):
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder, ignore_errors=True)
        options = override_settings(VEHICLECOUNT_UPLOAD_DIR=str(self.folder), FILE_UPLOAD_TEMP_DIR=str(self.folder))
        options.enable()
        self.addCleanup(options.disable)
        self.addCleanup(footage._jobs.clear)
        detector = mock.patch.object(counter, 'best_available', lambda: BrightBoxDetector(6))
        detector.start()
        self.addCleanup(detector.stop)

    def upload(self, name='road.avi', content=None):
        if content is None:
            path = self.folder / 'made.avi'
            write_video(path, moving_boxes((400, 60, 100, 70, 8)))
            content = path.read_bytes()
            path.unlink()
        return self.client.post('/footage/', {'video': SimpleUploadedFile(name, content)})

    def finish(self, url):
        for _ in range(200):
            job = self.client.get(f'{url}progress').json()
            if job['state'] not in ('ready', 'counting'):
                return job
            sleep(.05)
        self.fail('counting never finished')

    def test_upload_place_the_line_and_count(self):
        url = self.upload()['Location']
        self.assertContains(self.client.get(url), 'road.avi')
        self.assertEqual(self.client.get(f'{url}progress').json()['state'], 'ready')
        first = self.client.get(f'{url}picture')
        self.assertEqual(first['Content-Type'], 'image/jpeg')

        self.assertEqual(self.client.post(f'{url}start', {'line': 60}).status_code, 200)
        job = self.finish(url)
        self.assertEqual((job['state'], job['total'], job['by_kind'], job['percent']), ('done', 1, {'car': 1}, 100))
        self.assertNotEqual(self.client.get(f'{url}picture').content, first.content)
        self.assertEqual(list(self.folder.iterdir()), [])  # the video isn't kept
        self.assertEqual(self.client.post(f'{url}start', {'line': 60}).status_code, 409)

    def test_stopping_early_and_a_bad_line(self):
        url = self.upload()['Location']
        for line in ('', 'x', '0', '100'):
            self.assertEqual(self.client.post(f'{url}start', {'line': line}).status_code, 400)
        self.client.post(f'{url}stop')
        self.client.post(f'{url}start', {'line': 60})
        self.assertEqual(self.finish(url)['state'], 'stopped')
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_files_that_are_not_videos_are_refused_and_not_kept(self):
        self.assertContains(self.client.post('/footage/'), 'Choose a video first', status_code=400)
        self.assertContains(self.upload('notes.txt', b'hello'), 'not a video', status_code=400)
        self.assertContains(self.upload('broken.mp4', b'hello'), 'could not be read', status_code=400)
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_too_big_or_no_room_is_refused_before_reading(self):
        with mock.patch.object(footage, 'MAX_UPLOAD_MB', 0):
            self.assertContains(self.upload(content=b'x' * 100), 'is over', status_code=413)
        with mock.patch.object(footage.shutil, 'disk_usage', return_value=mock.Mock(free=0)):
            self.assertContains(self.upload(content=b'x'), 'enough free disk space', status_code=413)

    def test_unknown_footage_and_forged_requests(self):
        self.assertEqual(self.client.get('/footage/nope/progress').status_code, 404)
        self.assertEqual(Client(enforce_csrf_checks=True).post('/footage/nope/start').status_code, 403)

    def test_abandoned_uploads_are_cleaned_up(self):
        self.upload()
        for job in footage._jobs.values():
            job.touched -= footage.FORGET_AFTER + 1
        self.client.get('/footage/')
        self.assertEqual((footage._jobs, list(self.folder.iterdir())), ({}, []))


class DetectorTests(SimpleTestCase):
    def test_movement_is_used_when_the_model_is_missing_or_damaged(self):
        with tempfile.TemporaryDirectory() as folder:
            damaged = Path(folder) / 'damaged.onnx'
            damaged.write_bytes(b'not a model')
            for path in (Path(folder) / 'missing.onnx', damaged):
                with self.assertLogs(detectors.logger, 'WARNING'):
                    self.assertIsInstance(detectors.best_available(path), MovingShapeDetector)

    @unittest.skipUnless(detectors.MODEL_PATH.is_file(), 'the trained model file is not here')
    def test_trained_model_separates_a_lorry_from_the_car_beside_it(self):
        # In this frame the movement method sees the two as one shape
        capture = cv2.VideoCapture(str(views.VIDEO_PATH))
        for _ in range(1636):
            capture.grab()
        frame = cv2.resize(capture.retrieve()[1], counter.FRAME_SIZE, interpolation=cv2.INTER_AREA)
        capture.release()
        close = [found for found in YoloxDetector().find(frame) if found.h > 50]  # leaves out distant and parked cars
        self.assertEqual(sorted(found.kind for found in close), ['car', 'lorry'])
        self.assertEqual(YoloxDetector().find(blank()), [])

    def test_kinds_follow_the_model_in_use(self):
        # One confident vehicle of the third kind, from a model that knows six
        detector = YoloxDetector.__new__(YoloxDetector)
        detector._grids = {}
        out = np.zeros((1, 5040, 11), np.float32)
        out[0, 2000, [2, 3]] = 2
        out[0, 2000, [4, 7]] = .9
        detector._net = mock.Mock(forward=lambda: out)
        self.assertEqual([found.kind for found in detector.find(blank())], ['auto-rickshaw'])


@unittest.skipUnless(os.environ.get('VEHICLECOUNT_SLOW_TESTS') == '1',
                     'counts the 3-minute sample video; set VEHICLECOUNT_SLOW_TESTS=1')
class SampleVideoTests(SimpleTestCase):
    """189 vehicles cross the line when counted by eye."""

    def test_movement_method(self):
        total = counter.count_vehicles(views.VIDEO_PATH, detector=MovingShapeDetector()).total
        self.assertAlmostEqual(total, 189, delta=20)

    @unittest.skipUnless(detectors.MODEL_PATH.is_file(), 'the trained model file is not here')
    def test_trained_model(self):
        result = counter.count_vehicles(views.VIDEO_PATH, detector=YoloxDetector())
        print(result)
        self.assertAlmostEqual(result.total, 189, delta=6)


class ViewTests(SimpleTestCase):
    def test_homepage(self):
        self.assertEqual(self.client.get('/').status_code, 200)

    def test_video_counts_without_opening_a_window(self):
        with mock.patch.object(views, 'count_vehicles', return_value=CountResult(7, {'car': 5, 'lorry': 2}, 'trained model')) as count:
            res = self.client.get('/video/')
        self.assertContains(res, 'Total number of vehicles: 7')
        self.assertContains(res, 'Lorry: 2')
        self.assertContains(res, 'Counted by trained model')
        count.assert_called_once_with(views.VIDEO_PATH, show_window=False)

    @override_settings(VEHICLECOUNT_SHOW_WINDOW=False)
    def test_countpagecheck_reports_zero_instead_of_crashing(self):
        with mock.patch.object(views, 'count_vehicles', return_value=CountResult(0, {}, 'movement')):
            res = self.client.get('/countpagecheck')
        self.assertContains(res, 'Total number of vehicles: 0')

    def test_countpagecheck_shows_the_window_by_default(self):
        with mock.patch.object(views, 'count_vehicles', return_value=CountResult(3, {}, 'movement')) as count:
            self.client.get('/countpagecheck')
        count.assert_called_once_with(views.VIDEO_PATH, show_window=True)

    def test_missing_video_is_a_friendly_404(self):
        with mock.patch.object(views, 'VIDEO_PATH', Path('does-not-exist.mp4')):
            res = self.client.get('/video/')
        self.assertContains(res, 'Could not count vehicles', status_code=404)

    def test_removed_broken_route_is_gone(self):
        self.assertEqual(self.client.get('/countpage').status_code, 404)

    def test_static_image_is_served_without_debug(self):
        res = self.client.get('/static/image.png')
        self.assertEqual(res.status_code, 200)


class SettingsTests(SimpleTestCase):
    def test_debug_is_off_by_default(self):
        self.assertFalse(settings.DEBUG)

    def test_secret_key_is_not_the_leaked_one(self):
        self.assertNotEqual(settings.SECRET_KEY, OLD_LEAKED_KEY)
        self.assertGreaterEqual(len(settings.SECRET_KEY), 50)

    def test_only_local_hosts_allowed_by_default(self):
        self.assertIn('localhost', settings.ALLOWED_HOSTS)
        self.assertIn('127.0.0.1', settings.ALLOWED_HOSTS)
        self.assertNotIn('*', settings.ALLOWED_HOSTS)
