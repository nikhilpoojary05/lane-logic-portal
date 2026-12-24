"""Two ways to find the vehicles in one frame.

YoloxDetector uses a trained model and is the one to prefer.
MovingShapeDetector needs no model file and is used when that file is missing.

A detector's find(frame) returns a list of Detection, in frame pixels. The other
attributes tell the counter how to use it:
    every_n_frames   how often to call it
    min_sightings    checks a vehicle must be seen in before it can count
    max_missed       checks it can vanish for and still be the same vehicle
    reach            how far, in vehicle widths, it may be from where it was expected
    speed_smoothing  how much of the old speed to keep at each check, from 0 to 1
"""
import logging
from pathlib import Path
from typing import NamedTuple

import cv2
import numpy as np

logger = logging.getLogger(__name__)

# YOLOX-S, further trained on pictures of Indian traffic; see README for the sources.
MODEL_PATH = Path(__file__).resolve().parent.parent / 'models' / 'indian_vehicles_yolox_s.onnx'


class Detection(NamedTuple):
    x: float
    y: float
    w: float
    h: float
    kind: str = ''       # '' when the detector can't tell
    score: float = 1.0


class YoloxDetector:
    name = 'trained model'
    every_n_frames = 6      # a check takes ~0.16 s on a laptop, so this keeps up with 30 fps
    min_sightings = 2
    max_missed = 2
    reach = 1.0             # nearby vehicles move about their own width between checks
    speed_smoothing = 0.3

    # Width, height; both must be multiples of 32. Turned on its side for upright video.
    INPUT_SIZE = (640, 384)
    MIN_SCORE = 0.35
    OVERLAP = 0.5            # boxes overlapping more than this are the same vehicle
    # The kinds each model knows, by how many it was trained on
    KINDS = {
        80: {2: 'car', 3: 'motorbike', 5: 'bus', 7: 'lorry'},   # everyday objects (COCO)
        6: dict(enumerate(['car', 'motorbike', 'auto-rickshaw', 'bus', 'lorry', 'bicycle'])),  # Indian traffic
    }

    def __init__(self, model_path=MODEL_PATH):
        self._net = cv2.dnn.readNet(str(model_path))
        self._grids = {}

    def _grid(self, width, height):
        """The position and size of each of the model's cells, for one input size."""
        if (width, height) in self._grids:
            return self._grids[width, height]
        cells, strides = [], []
        for stride in (8, 16, 32):
            rows, cols = np.mgrid[:height // stride, :width // stride]
            cells.append(np.stack([cols, rows], axis=-1).reshape(-1, 2))
            strides.append(np.full((cells[-1].shape[0], 1), stride))
        self._grids[width, height] = np.vstack(cells), np.vstack(strides)
        return self._grids[width, height]

    def find(self, frame):
        width, height = self.INPUT_SIZE
        if frame.shape[0] > frame.shape[1]:
            width, height = height, width
        cells, strides = self._grid(width, height)
        scale = min(width / frame.shape[1], height / frame.shape[0])
        small = cv2.resize(frame, None, fx=scale, fy=scale)
        padded = np.full((height, width, 3), 114, np.float32)
        padded[:small.shape[0], :small.shape[1]] = small
        # OpenCV's own BGR order: this model scores clearly lower with RGB
        self._net.setInput(padded.transpose(2, 0, 1)[None].copy())
        out = self._net.forward()
        out = out.reshape(-1, out.shape[-1])  # one row per cell: box, score, then a score per kind

        names = self.KINDS[out.shape[1] - 5]
        class_ids = np.array(list(names))
        scores = out[:, 4:5] * out[:, 5:][:, class_ids]
        best, score = scores.argmax(axis=1), scores.max(axis=1)
        keep = score > self.MIN_SCORE
        if not keep.any():
            return []
        centres = (out[keep, :2] + cells[keep]) * strides[keep]
        sizes = np.exp(out[keep, 2:4]) * strides[keep]
        boxes = np.hstack([centres - sizes / 2, sizes]) / scale
        kinds, score = class_ids[best[keep]], score[keep]
        chosen = cv2.dnn.NMSBoxes(boxes.tolist(), score.tolist(), self.MIN_SCORE, self.OVERLAP)
        return [Detection(*boxes[i].tolist(), names[int(kinds[i])], float(score[i]))
                for i in np.array(chosen).ravel()]


class MovingShapeDetector:
    """Background subtraction: anything big enough that moves. The camera must
    stay still, overlapping vehicles can merge into one, and traffic that is
    almost stationary fades into the background."""
    name = 'movement'
    every_n_frames = 1
    min_sightings = 4
    max_missed = 8
    reach = 0.7
    speed_smoothing = 0.6   # the edges of moving shapes jitter from frame to frame

    MIN_WIDTH = 20          # about the size of a motorbike at the line
    MIN_HEIGHT = 20
    MAX_WIDTH = 400         # wider than any lorry: a lighting change or camera knock
    WARMUP_FRAMES = 15      # the background model needs a moment to settle
    SENSITIVITY = 40        # MOG2 variance threshold: higher ignores more noise

    def __init__(self):
        self._frames_seen = 0
        self._subtractor = cv2.createBackgroundSubtractorMOG2(
            history=300, varThreshold=self.SENSITIVITY, detectShadows=True)

    def find(self, frame):
        mask = self._subtractor.apply(cv2.GaussianBlur(frame, (3, 3), 0))
        self._frames_seen += 1
        if self._frames_seen <= self.WARMUP_FRAMES:
            return []
        # MOG2 marks shadows grey (127). Dropping them keeps neighbours apart.
        _, mask = cv2.threshold(mask, 200, 255, cv2.THRESH_BINARY)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        boxes = (cv2.boundingRect(contour) for contour in contours)
        return [Detection(x, y, w, h) for x, y, w, h in boxes
                if self.MIN_WIDTH <= w < self.MAX_WIDTH and h >= self.MIN_HEIGHT]


def best_available(model_path=MODEL_PATH):
    """The trained model if its file is there and loads, otherwise movement."""
    if Path(model_path).is_file():
        try:
            return YoloxDetector(model_path)
        except cv2.error as err:
            logger.warning('Could not load %s, counting by movement instead: %s', model_path, err)
    else:
        logger.warning('%s is missing, counting by movement instead', model_path)
    return MovingShapeDetector()
