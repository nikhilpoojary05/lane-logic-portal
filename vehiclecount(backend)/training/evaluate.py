"""Score models on the test pictures, which training never sees, using the vehicle counter's own detector.

A detection is right if it overlaps a real vehicle of its kind by at least half (IoU 0.5).
Found (recall) and right (precision) are at the counter's own confidence threshold;
AP50 sums up every threshold.

    python evaluate.py model.onnx [another.onnx ...]
"""
import sys
from pathlib import Path

import cv2
import numpy as np

from common import KINDS, load_labels

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from vehiclecount.detectors import YoloxDetector  # noqa: E402

ANY = len(KINDS)


def overlap(box, others):
    width = np.minimum(box[2], others[:, 2]) - np.maximum(box[0], others[:, 0])
    height = np.minimum(box[3], others[:, 3]) - np.maximum(box[1], others[:, 1])
    shared = width.clip(0) * height.clip(0)
    areas = (others[:, 2] - others[:, 0]) * (others[:, 3] - others[:, 1])
    return shared / ((box[2] - box[0]) * (box[3] - box[1]) + areas - shared)


def check(detections, real):
    """Whether each detection, most confident first, is right. Each real vehicle can be found once."""
    taken, right = {picture: np.zeros(len(boxes), bool) for picture, boxes in real.items()}, []
    for _, picture, box in sorted(detections, key=lambda found: -found[0]):
        hit = False
        if picture in real:
            overlaps = overlap(box, real[picture])
            overlaps[taken[picture]] = 0
            best = overlaps.argmax()
            if overlaps[best] >= 0.5:
                taken[picture][best] = hit = True
        right.append(hit)
    return np.array(right, bool)


def average_precision(right, total):
    if not right.any():
        return 0
    found = right.cumsum() / total
    precision = right.cumsum() / np.arange(1, len(right) + 1)
    precision = np.maximum.accumulate(precision[::-1])[::-1]
    levels = np.linspace(0, 1, 101)
    return sum(precision[np.searchsorted(found, level)] for level in levels if level <= found[-1]) / len(levels)


def score(model_path, pictures):
    detector = YoloxDetector(model_path)
    threshold, detector.MIN_SCORE = detector.MIN_SCORE, 0.01
    detections, real = [], {}
    for number, (path, boxes) in enumerate(pictures):
        picture = cv2.imread(str(path))
        height, width = picture.shape[:2]
        real[number] = boxes * [width, height, width, height, 1]
        detections += [(d.score, number, (d.x, d.y, d.x + d.w, d.y + d.h), KINDS.index(d.kind))
                       for d in detector.find(picture)]

    print(f'\n{Path(model_path).name} on {len(pictures)} pictures')
    print(f'{"":14}{"real":>6}{"found":>8}{"right":>8}{"AP50":>7}')
    averages = []
    for kind, name in enumerate([*KINDS, 'any vehicle']):
        wanted = {n: boxes[(boxes[:, 4] == kind) | (kind == ANY), :4] for n, boxes in real.items()}
        wanted = {n: boxes for n, boxes in wanted.items() if len(boxes)}
        total = sum(map(len, wanted.values()))
        ours = [d[:3] for d in detections if kind in (d[3], ANY)]
        right = check(ours, wanted)
        used = right[:sum(d[0] > threshold for d in ours)]
        averages.append(average_precision(right, total))
        print(f'{name:14}{total:6}{used.sum() / total:8.1%}{used.mean() if len(used) else 0:8.1%}{averages[-1]:7.1%}')
    print(f'Mean AP50 of the {len(KINDS)} kinds: {np.mean(averages[:-1]):.1%}')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    test_pictures = load_labels('val')
    for model in sys.argv[1:]:
        score(model, test_pictures)
