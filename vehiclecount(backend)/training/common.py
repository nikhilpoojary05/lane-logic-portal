"""Shared by the training scripts: folders, vehicle kinds, labels and the model."""
import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np

# Everything large lives here: pictures, YOLOX code, saved models. Not in git.
WORK = Path(os.environ.get('TRAINING_DIR') or Path(__file__).parent / 'work').resolve()
YOLOX_CODE = WORK / 'YOLOX-0.3.0'

# What the vehicle counter feeds the model (it turns this on its side for upright video)
WIDTH, HEIGHT = 640, 384

# UVH-26's vehicle types, merged into the six kinds the counter reports. Its 'Others' is left out.
KINDS = ['car', 'motorbike', 'auto-rickshaw', 'bus', 'lorry', 'bicycle']
KIND_OF = {
    'Hatchback': 0, 'Sedan': 0, 'SUV': 0, 'MUV': 0, 'Van': 0,
    'Two-wheeler': 1,
    'Three-wheeler': 2,
    'Bus': 3, 'Mini-bus': 3, 'Tempo-traveller': 3,
    'Truck': 4, 'LCV': 4,
    'Bicycle': 5,
}


def load_labels(part):
    """[(picture path, boxes)] for the downloaded pictures of 'train' or 'val'.
    Each box is [x1, y1, x2, y2, kind], with positions as fractions of the picture."""
    labels = json.loads((WORK / 'data' / f'{part}.json').read_text())
    types = {c['id']: c['name'] for c in labels['categories']}
    downloaded = {path.stem: path for path in (WORK / 'data' / part).glob('*.jpg')}
    pictures = {i['id']: (downloaded[Path(i['file_name']).stem], i['width'], i['height'], [])
                for i in labels['images'] if Path(i['file_name']).stem in downloaded}
    for label in labels['annotations']:
        kind = KIND_OF.get(types[label['category_id']])
        if label['image_id'] in pictures and kind is not None:
            _, width, height, boxes = pictures[label['image_id']]
            x, y, w, h = label['bbox']
            boxes.append([x / width, y / height, (x + w) / width, (y + h) / height, kind])
    return [(path, np.array(boxes, np.float32).reshape(-1, 5)) for path, _, _, boxes in pictures.values()]


def build_model():
    """YOLOX-S for our kinds, with untrained weights."""
    import torch
    sys.path.insert(0, str(YOLOX_CODE))
    from yolox.models import YOLOPAFPN, YOLOX, YOLOXHead
    channels = [256, 512, 1024]
    model = YOLOX(YOLOPAFPN(0.33, 0.5, in_channels=channels), YOLOXHead(len(KINDS), 0.5, in_channels=channels))
    for layer in model.modules():
        if isinstance(layer, torch.nn.BatchNorm2d):
            layer.eps, layer.momentum = 1e-3, 0.03
    model.head.initialize_biases(1e-2)
    return model


def letterbox(picture):
    """The picture shrunk to fit WIDTH x HEIGHT and padded with grey, and its size inside that."""
    scale = min(WIDTH / picture.shape[1], HEIGHT / picture.shape[0])
    small = cv2.resize(picture, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    padded = np.full((HEIGHT, WIDTH, 3), 114, np.uint8)
    padded[:small.shape[0], :small.shape[1]] = small
    return padded, small.shape[1], small.shape[0]
