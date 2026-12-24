"""Count vehicles crossing a horizontal line in a video.

A detector finds the vehicles in a frame (see detectors.py). Each one is then
followed from check to check and counted once, when it passes from one side of
the line to the other.

Kept free of Django so it can be tested headlessly.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from math import hypot
from pathlib import Path
from time import perf_counter

import cv2

from vehiclecount.detectors import best_available

FRAME_SIZE = (960, 540)     # a widescreen frame after shrinking; every size below is in these pixels
LINE_Y = 340                # y position of the counting line in the sample video
SAMPLE_LINE = LINE_Y / FRAME_SIZE[1]    # the same, as a fraction of the height
MIN_TRAVEL = 15             # px it must have moved up or down; swaying trees don't
MIN_MATCH_DISTANCE = 25     # px a vehicle may be from where it was expected

DEFAULT_FPS = 30
WINDOW_NAME = "Video Original"
ESC_KEY = 27


class VideoNotFound(Exception):
    pass


@dataclass
class CountResult:
    total: int
    by_kind: dict       # e.g. {'car': 160, 'lorry': 26}; empty if kinds aren't known
    method: str


@dataclass
class Track:
    """One vehicle followed across checks. x and y are its centre; vx and vy
    are how far it moves between two checks."""
    x: float
    y: float
    w: float
    h: float
    start_y: float
    last_seen: int
    vx: float = 0.0
    vy: float = 0.0
    sightings: int = 1
    counted: bool = False
    kind_scores: Counter = field(default_factory=Counter)

    @property
    def kind(self):
        return self.kind_scores.most_common(1)[0][0] if self.kind_scores else ''

    def move_to(self, x, y, found, check_no, smoothing):
        gap = check_no - self.last_seen
        # While missing, x and y were already moved on by the expected speed, so
        # the difference is the error in that guess, not the whole movement.
        coasted = gap - 1
        vx = (x - self.x + coasted * self.vx) / gap
        vy = (y - self.y + coasted * self.vy) / gap
        keep = smoothing if self.sightings > 1 else 0.0
        self.vx = keep * self.vx + (1 - keep) * vx
        self.vy = keep * self.vy + (1 - keep) * vy
        self.x, self.y, self.w, self.h = x, y, found.w, found.h
        self.last_seen = check_no
        self.sightings += 1
        self.note_kind(found)

    def note_kind(self, found):
        if found.kind:
            self.kind_scores[found.kind] += found.score


class VehicleCounter:
    """Give it each check's detections in order; `total` is the count so far."""

    def __init__(self, detector, line_y=LINE_Y):
        self.total = 0
        self.line_y = line_y
        self.by_kind = Counter()
        self._detector = detector
        self._check_no = 0
        self._tracks = []

    def update(self, detections):
        """Match detections to known vehicles, closest pairs first.
        Returns how many crossed the line since the last check."""
        centres = [(found.x + found.w / 2, found.y + found.h / 2) for found in detections]
        pairs = sorted(
            (hypot(track.x + track.vx - x, track.y + track.vy - y), t, d)
            for t, track in enumerate(self._tracks)
            for d, (x, y) in enumerate(centres))
        matched_tracks, matched, crossings = set(), set(), 0
        for distance, t, d in pairs:
            track, found = self._tracks[t], detections[d]
            if t in matched_tracks or d in matched:
                continue
            if distance > max(MIN_MATCH_DISTANCE, self._detector.reach * max(track.w, found.w)):
                continue
            matched_tracks.add(t)
            matched.add(d)
            track.move_to(*centres[d], found, self._check_no, self._detector.speed_smoothing)
            if not track.counted and self._has_crossed(track):
                track.counted = True
                crossings += 1
                if track.kind:
                    self.by_kind[track.kind] += 1

        for t, track in enumerate(self._tracks):
            if t not in matched_tracks:  # keep it moving while it is hidden
                track.x += track.vx
                track.y += track.vy
        self._tracks = [track for track in self._tracks
                        if self._check_no - track.last_seen <= self._detector.max_missed]
        for d, found in enumerate(detections):
            if d not in matched:
                x, y = centres[d]
                track = Track(x, y, found.w, found.h, start_y=y, last_seen=self._check_no)
                track.note_kind(found)
                self._tracks.append(track)
        self.total += crossings
        self._check_no += 1
        return crossings

    def _has_crossed(self, track):
        return ((track.start_y - self.line_y) * (track.y - self.line_y) <= 0
                and track.sightings >= self._detector.min_sightings
                and abs(track.y - track.start_y) >= MIN_TRAVEL)

    def in_view(self):
        """The vehicles seen in the latest check."""
        return [track for track in self._tracks if track.last_seen == self._check_no - 1]


def _draw(frame, tracks, progress, total, flash, line_y=LINE_Y):
    """progress is how far this frame is towards the next check, from 0 to 1."""
    width = frame.shape[1]
    colour = (0, 127, 255) if flash else (255, 127, 0)
    cv2.line(frame, (12, line_y), (width - 12, line_y), colour, 2)
    for track in tracks:
        x = int(track.x + track.vx * progress - track.w / 2)
        y = int(track.y + track.vy * progress - track.h / 2)
        cv2.rectangle(frame, (x, y), (x + int(track.w), y + int(track.h)), (0, 255, 0), 1)
        if track.kind:
            cv2.putText(frame, track.kind, (x, y - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 255, 0), 1)
    cv2.putText(frame, f"VEHICLE COUNT : {total}", (width // 2 - 150, 35),
                cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 255), 2)


def shrink(frame):
    """Scale so the longer side is 960, keeping the shape (phones film upright too)."""
    height, width = frame.shape[:2]
    scale = max(FRAME_SIZE) / max(height, width)
    return cv2.resize(frame, (round(width * scale), round(height * scale)), interpolation=cv2.INTER_AREA)


def frames_between_checks(detector, fps):
    """Detectors are set up for 30 fps; keep the same time between checks at other rates."""
    if detector.every_n_frames == 1 or not 5 <= fps <= 240:
        return detector.every_n_frames
    return max(1, round(detector.every_n_frames * fps / DEFAULT_FPS))


def _count_quietly(capture, detector, counter, line, on_check):
    every = frames_between_checks(detector, capture.get(cv2.CAP_PROP_FPS))
    frame_no = 0
    while capture.grab():  # skipped frames are never unpacked, which saves time
        if frame_no % every == 0:
            ok, frame = capture.retrieve()
            if ok:
                frame = shrink(frame)
                counter.line_y = round(line * frame.shape[0])
                crossings = counter.update(detector.find(frame))
                if on_check:
                    _draw(frame, counter.in_view(), 0, counter.total, crossings > 0, counter.line_y)
                    if on_check(frame, frame_no, counter) is False:
                        return
        frame_no += 1


def _count_on_screen(capture, detector, counter):
    """Play the video at normal speed. While one group of frames is showing, the
    first frame of the next group is checked in the background."""
    def read():
        ok, frame = capture.read()
        return shrink(frame) if ok else None

    frame_time = 1 / (capture.get(cv2.CAP_PROP_FPS) or DEFAULT_FPS)
    cv2.namedWindow(WINDOW_NAME, cv2.WINDOW_NORMAL)
    cv2.setWindowProperty(WINDOW_NAME, cv2.WND_PROP_FULLSCREEN, cv2.WINDOW_FULLSCREEN)
    with ThreadPoolExecutor(max_workers=1) as background:
        opening = (read() for _ in range(detector.every_n_frames))
        group = [frame for frame in opening if frame is not None]
        check = background.submit(detector.find, group[0].copy()) if group else None
        while group:
            crossings = counter.update(check.result())
            upcoming = []
            for position in range(len(group)):
                started = perf_counter()
                frame = read()
                if frame is not None:
                    upcoming.append(frame)
                    if len(upcoming) == 1:
                        check = background.submit(detector.find, frame.copy())
                _draw(group[position], counter.in_view(), position / detector.every_n_frames,
                      counter.total, flash=crossings > 0)
                cv2.imshow(WINDOW_NAME, group[position])
                spare_ms = int((frame_time - (perf_counter() - started)) * 1000)
                if cv2.waitKey(max(1, spare_ms)) == ESC_KEY:
                    return
            group = upcoming


def count_vehicles(source, show_window=False, detector=None, line=SAMPLE_LINE, on_check=None):
    """Count vehicles in a video file (path) or camera (int index).

    With show_window=True, plays the annotated video full screen on this
    machine; ESC stops early and returns the count so far. That is only for the
    sample video; other footage uses the options below without a window.

    line is where to count, as a fraction of the picture's height from the top.
    on_check(annotated frame, frame number, counter) is called after each check;
    returning False stops the count.

    Raises VideoNotFound if the source can't be opened.
    """
    if not isinstance(source, int) and not Path(source).is_file():
        raise VideoNotFound(f"Video not found: {source}")

    capture = cv2.VideoCapture(source if isinstance(source, int) else str(source))
    if not capture.isOpened():
        raise VideoNotFound(f"Could not open video source: {source}")

    try:
        detector = detector or best_available()
        counter = VehicleCounter(detector)
        if show_window:
            _count_on_screen(capture, detector, counter)
        else:
            _count_quietly(capture, detector, counter, line, on_check)
    finally:
        capture.release()
        if show_window:
            cv2.destroyAllWindows()

    return CountResult(counter.total, dict(counter.by_kind.most_common()), detector.name)
