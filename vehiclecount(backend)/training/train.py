"""Train YOLOX-S further on the downloaded pictures. Needs an NVIDIA graphics card (about 1.5 GB of its memory).

Progress is saved after every epoch (one pass through the pictures); run it again to carry on.
The model comes out as trained.pth.

    python train.py [--epochs 25]
    python train.py --try-for 40      # seconds: check that it runs, and how fast, saving nothing
"""
import argparse
import copy
import ctypes
import math
import os
import random
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import torch

from common import HEIGHT, KINDS, WIDTH, WORK, build_model, letterbox, load_labels

BATCH = 8
LEARNING_RATE = 0.01 * BATCH / 64 * 0.5     # half YOLOX's own: the model already knows vehicles
PLAIN_EPOCHS = 3                            # the last epochs use untouched pictures
MAX_BOXES = 150
WORKERS, BATCHES_AHEAD = 3, 2
MIN_FREE_GB = 0.4


class Pictures:
    """Training pictures, changed a little differently each time they are used."""

    def __init__(self, items):
        self.items = items
        self.vary = True

    def __len__(self):
        return len(self.items)

    def __getitem__(self, index):
        if not self.vary:
            path, boxes = self.items[index]
            picture, width, height = letterbox(cv2.imread(str(path)))
            boxes = boxes * [width, height, width, height, 1]
        elif random.random() < 0.5:
            picture, boxes = self.four_together(index)
        else:
            picture, boxes = self.zoomed(index, 0.8, 2.0)

        if random.random() < 0.5:   # mirror
            picture = picture[:, ::-1]
            boxes[:, [0, 2]] = WIDTH - boxes[:, [2, 0]]
        if self.vary:               # weather and time of day
            picture = picture.astype(np.float32) * random.uniform(0.6, 1.35) + random.uniform(-20, 20)
            picture = np.clip(picture, 0, 255)

        # YOLOX wants [kind, centre x, centre y, width, height], padded with zeros
        boxes = boxes[:MAX_BOXES]
        target = np.zeros((MAX_BOXES, 5), np.float32)
        x1, y1, x2, y2, kind = boxes.T
        target[:len(boxes)] = np.stack([kind, (x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1], axis=1)
        pixels = np.array(picture, np.float32).transpose(2, 0, 1).copy()
        return torch.from_numpy(pixels), torch.from_numpy(target)

    def zoomed(self, index, smallest, largest):
        """One picture at a random size and position."""
        path, boxes = self.items[index]
        picture = cv2.imread(str(path))
        height, width = picture.shape[:2]
        scale = min(WIDTH / width, HEIGHT / height) * random.uniform(smallest, largest)
        left, top = (random.uniform(min(0, room), max(0, room))
                     for room in (WIDTH - width * scale, HEIGHT - height * scale))
        out = cv2.warpAffine(picture, np.float32([[scale, 0, left], [0, scale, top]]), (WIDTH, HEIGHT),
                             flags=cv2.INTER_AREA, borderValue=(114, 114, 114))
        boxes = boxes * [width * scale, height * scale, width * scale, height * scale, 1] + [left, top, left, top, 0]
        return out, keep_visible(boxes)

    def four_together(self, index):
        """A random part of four pictures laid side by side (YOLO's "mosaic")."""
        sheet, all_boxes = np.zeros((HEIGHT * 2, WIDTH * 2, 3), np.uint8), []
        for corner in range(4):
            picture, boxes = self.zoomed(index if corner == 0 else random.randrange(len(self)), 1.0, 1.6)
            left, top = corner % 2 * WIDTH, corner // 2 * HEIGHT
            sheet[top:top + HEIGHT, left:left + WIDTH] = picture
            all_boxes.append(boxes + [left, top, left, top, 0])
        scale = random.uniform(0.5, 1.0)
        width, height = int(WIDTH / scale), int(HEIGHT / scale)
        left, top = random.randint(0, 2 * WIDTH - width), random.randint(0, 2 * HEIGHT - height)
        part = cv2.resize(sheet[top:top + height, left:left + width], (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA)
        boxes = (np.concatenate(all_boxes) - [left, top, left, top, 0]) * [scale, scale, scale, scale, 1]
        return part, keep_visible(boxes)


def keep_visible(boxes):
    """Cut boxes to the picture, dropping those mostly outside it."""
    whole = (boxes[:, 2] - boxes[:, 0]) * (boxes[:, 3] - boxes[:, 1])
    boxes[:, [0, 2]] = boxes[:, [0, 2]].clip(0, WIDTH)
    boxes[:, [1, 3]] = boxes[:, [1, 3]].clip(0, HEIGHT)
    width, height = boxes[:, 2] - boxes[:, 0], boxes[:, 3] - boxes[:, 1]
    return boxes[(width > 3) & (height > 3) & (width * height > 0.3 * whole)]


def batches(pictures):
    """Shuffled batches, prepared by threads: separate processes would each need gigabytes of memory."""
    order = torch.randperm(len(pictures)).tolist()
    groups = [order[i:i + BATCH] for i in range(0, len(order) - BATCH + 1, BATCH)]
    with ThreadPoolExecutor(WORKERS) as pool:
        def prepare(group):
            return [pool.submit(pictures.__getitem__, index) for index in group]
        waiting = [prepare(group) for group in groups[:BATCHES_AHEAD]]
        for number in range(len(groups)):
            ready = [item.result() for item in waiting.pop(0)]
            if number + BATCHES_AHEAD < len(groups):
                waiting.append(prepare(groups[number + BATCHES_AHEAD]))
            yield tuple(torch.stack(part).pin_memory() for part in zip(*ready))


def free_memory_gb():
    """Memory Windows can still hand out. When it runs out, other programs crash too."""
    if os.name != 'nt':
        return math.inf

    class Status(ctypes.Structure):
        _fields_ = [('length', ctypes.c_ulong), ('load', ctypes.c_ulong)] + [
            (name, ctypes.c_ulonglong) for name in
            ('ram', 'free_ram', 'commit', 'free_commit', 'virtual', 'free_virtual', 'extended')]
    status = Status(length=ctypes.sizeof(Status))
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status))
    return status.free_commit / 2**30


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--epochs', type=int, default=25)
    parser.add_argument('--try-for', type=float, metavar='SECONDS')
    options = parser.parse_args()
    if not torch.cuda.is_available():
        sys.exit('No NVIDIA graphics card found, or PyTorch was installed without CUDA.')

    cv2.setNumThreads(1)
    torch.set_num_threads(2)
    torch.manual_seed(1)
    torch.backends.cudnn.benchmark = True

    pictures = Pictures(load_labels('train'))
    print(len(pictures), 'pictures,', sum(len(boxes) for _, boxes in pictures.items), 'vehicles', flush=True)

    # Start from YOLOX-S as trained on everyday objects, except the layers that name the kinds
    model = build_model().cuda()
    ours = model.state_dict()
    theirs = torch.load(WORK / 'yolox_s.pth', map_location='cpu', weights_only=True)['model']
    model.load_state_dict({name: value for name, value in theirs.items()
                           if name in ours and ours[name].shape == value.shape}, strict=False)

    optimizer = torch.optim.SGD([
        {'params': [p for p in model.parameters() if p.ndim > 1], 'weight_decay': 5e-4},
        {'params': [p for p in model.parameters() if p.ndim <= 1], 'weight_decay': 0},
    ], LEARNING_RATE, momentum=0.9, nesterov=True)
    scaler = torch.amp.GradScaler('cuda')
    average = copy.deepcopy(model).eval()   # a running average of the weights scores better than the last ones

    per_epoch = len(pictures) // BATCH
    total, first = per_epoch * options.epochs, 0
    saved = WORK / 'progress.pth'
    if saved.exists() and not options.try_for:
        state = torch.load(saved, map_location='cpu', weights_only=True)
        if (state['epochs'], state['per']) != (options.epochs, per_epoch):
            sys.exit(f'{saved} is from a run with other settings. Move it away to start again.')
        for name, part in (('model', model), ('ema', average), ('opt', optimizer), ('scaler', scaler)):
            part.load_state_dict(state[name])
        first = state['epoch']
        print('Carrying on after epoch', first, flush=True)

    step, start = first * per_epoch, time.time()
    for epoch in range(first + 1, options.epochs + 1):
        pictures.vary = epoch <= options.epochs - PLAIN_EPOCHS
        model.head.use_l1 = not pictures.vary
        model.train()
        loss_sum = 0
        for pixels, targets in batches(pictures):
            warm_up = min(1, (step + 1) / per_epoch)
            cool_down = 0.05 + 0.95 * (1 + math.cos(math.pi * step / total)) / 2
            for group in optimizer.param_groups:
                group['lr'] = LEARNING_RATE * warm_up * cool_down
            with torch.autocast('cuda'):
                loss = model(pixels.cuda(non_blocking=True), targets.cuda(non_blocking=True))['total_loss']
            optimizer.zero_grad(set_to_none=True)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            step += 1
            loss_sum += loss.item()

            keep = 0.9995 * (1 - math.exp(-step / 500))
            with torch.no_grad():
                for old, new in zip(average.state_dict().values(), model.state_dict().values()):
                    if old.dtype.is_floating_point:
                        old.mul_(keep).add_(new, alpha=1 - keep)
                    else:
                        old.copy_(new)

            if options.try_for and time.time() - start > options.try_for:
                pace = (time.time() - start) / step
                print(f'Works: loss {loss_sum / step:.2f} after {step} steps, {pace:.2f} s each. '
                      f'{options.epochs} epochs would take about {total * pace / 60:.0f} min.')
                return
            if step % 20 == 0 and free_memory_gb() < MIN_FREE_GB:
                sys.exit('Stopped because memory is nearly full. Finished epochs are saved; run again to carry on.')

        torch.save(average.state_dict(), WORK / 'trained.pth')
        torch.save({'epoch': epoch, 'epochs': options.epochs, 'per': per_epoch, 'model': model.state_dict(),
                    'ema': average.state_dict(), 'opt': optimizer.state_dict(), 'scaler': scaler.state_dict()},
                   saved.with_suffix('.new'))
        os.replace(saved.with_suffix('.new'), saved)
        print(f'Epoch {epoch} of {options.epochs}: loss {loss_sum / per_epoch:.2f}, '
              f'{(time.time() - start) / 60:.1f} min', flush=True)


if __name__ == '__main__':
    main()
