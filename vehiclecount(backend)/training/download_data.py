"""Download the labels, a random sample of UVH-26 pictures, and the YOLOX code and starting weights.

Pictures are shrunk to 1280 px JPEGs as they arrive: about 12 GB is downloaded and 1 GB kept.
Safe to stop and run again: it carries on where it left off.

    python download_data.py [--train 3000] [--test 500]
"""
import argparse
import io
import json
import random
import re
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

from common import WORK, YOLOX_CODE

SITE = 'https://huggingface.co'
DATASET = 'datasets/iisc-aim/UVH-26'
FILES = f'{SITE}/{DATASET}/resolve/main'
YOLOX = 'https://github.com/Megvii-BaseDetection/YOLOX'
SEED = 26   # the same sample every time


def fetch(url, tries=5):
    for attempt in range(1, tries + 1):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                return response.read()
        except OSError:
            if attempt == tries:
                raise
            time.sleep(5 * attempt)


def save_once(url, path):
    if not path.exists():
        print('Downloading', path.name, flush=True)
        path.write_bytes(fetch(url))


def picture_addresses():
    """{'train/123.png': its path in the dataset}, for every picture."""
    cache = WORK / 'data' / 'paths.json'
    if cache.exists():
        return json.loads(cache.read_text())
    url, addresses = f'{SITE}/api/{DATASET}/tree/main?recursive=true&limit=1000', {}
    while url:
        with urllib.request.urlopen(url, timeout=60) as response:
            for file in json.load(response):
                if file['path'].endswith('.png'):
                    part = 'train' if 'Train' in file['path'] else 'val'
                    addresses[f"{part}/{file['path'].split('/')[-1]}"] = file['path']
            following = re.search('<([^>]+)>; rel="next"', response.headers.get('Link') or '')
        url = following and following[1]
    cache.write_text(json.dumps(addresses))
    return addresses


def save_picture(job):
    address, path = job
    if path.exists():
        return
    picture = cv2.imdecode(np.frombuffer(fetch(f'{FILES}/{address}'), np.uint8), cv2.IMREAD_COLOR)
    height, width = picture.shape[:2]
    small = cv2.resize(picture, (1280, round(height * 1280 / width)), interpolation=cv2.INTER_AREA)
    path.write_bytes(cv2.imencode('.jpg', small, [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tobytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--train', type=int, default=3000, help='pictures to learn from')
    parser.add_argument('--test', type=int, default=500, help='pictures kept aside for evaluate.py')
    options = parser.parse_args()

    data = WORK / 'data'
    data.mkdir(parents=True, exist_ok=True)
    save_once(f'{FILES}/UVH-26-Train/UVH-26-MV-Train.json', data / 'train.json')
    save_once(f'{FILES}/UVH-26-Val/UVH-26-MV-Val.json', data / 'val.json')
    save_once(f'{YOLOX}/releases/download/0.1.1rc0/yolox_s.pth', WORK / 'yolox_s.pth')
    if not YOLOX_CODE.exists():
        zipfile.ZipFile(io.BytesIO(fetch(f'{YOLOX}/archive/refs/tags/0.3.0.zip'))).extractall(WORK)

    addresses, jobs = picture_addresses(), []
    for part, count in (('val', options.test), ('train', options.train)):
        (data / part).mkdir(exist_ok=True)
        names = sorted(i['file_name'] for i in json.loads((data / f'{part}.json').read_text())['images'])
        for name in random.Random(SEED).sample(names, count):
            jobs.append((addresses[f'{part}/{name}'], data / part / name.replace('.png', '.jpg')))
    with ThreadPoolExecutor(8) as pool:
        for done, _ in enumerate(pool.map(save_picture, jobs), 1):
            if done % 100 == 0 or done == len(jobs):
                print(f'{done} of {len(jobs)} pictures', flush=True)


if __name__ == '__main__':
    main()
