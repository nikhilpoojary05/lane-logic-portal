# Training the vehicle model

These scripts made `../models/indian_vehicles_yolox_s.onnx`, the model the vehicle counter uses. You only need
them to train it again or improve it.

## What they do

YOLOX-S already recognises everyday objects. Training starts from there and continues on 3,000 pictures of
Indian traffic, sampled from [UVH-26](https://huggingface.co/datasets/iisc-aim/UVH-26) (IISc Bangalore, CC BY 4.0),
with its 14 vehicle types merged into six. Pictures are 640×384 when they reach the model, as in the counter. Each
is varied a little every time: size, position, mirroring, brightness, and sometimes four are combined.

## Results

On 500 pictures from the dataset's validation set, never used in training:

| | Vehicles | Found (recall) | Right (precision) | AP50 | AP50 before |
|---|---|---|---|---|---|
| Car | 1,320 | 93.0% | 86.3% | 94.0% | 84.8% |
| Motorbike, scooter | 2,880 | 85.7% | 82.7% | 89.2% | 42.6% |
| Auto-rickshaw | 1,013 | 85.6% | 88.8% | 89.2% | – |
| Bus | 208 | 76.9% | 83.8% | 77.1% | 43.3% |
| Lorry | 588 | 77.4% | 76.5% | 78.9% | 43.0% |
| Bicycle | 61 | 55.7% | 81.0% | 55.2% | – |
| Any vehicle | 6,070 | 88.0% | 86.1% | 92.2% | 65.3% |

Found and right are at the counter's confidence threshold (0.35). There are few buses and bicycles in the test
pictures, so those rows are rougher. UVH-26 is from fixed traffic cameras: expect lower figures from other angles.

## Run it

You need an NVIDIA graphics card, Python 3.11 and about 12 GB of disk space, mostly for PyTorch. The
pictures are about 12 GB to download, but are shrunk to 1 GB as they arrive. From this folder:

```bash
python -m venv work/venv
work/venv/Scripts/activate        # Linux: source work/venv/bin/activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu126
pip install -r requirements.txt

python download_data.py           # pictures, labels, YOLOX and its starting weights
python train.py --try-for 40      # check that it runs, and how long it would take
python train.py                   # 25 epochs, about 50 minutes on an RTX 3050 laptop
python export_onnx.py             # makes work/indian_vehicles_yolox_s.onnx
python evaluate.py work/indian_vehicles_yolox_s.onnx ../models/indian_vehicles_yolox_s.onnx
```

To use the new model, copy it over the one in `../models/`. Training saves its progress after every epoch;
if it stops, run `train.py` again to carry on. Set `TRAINING_DIR` to keep everything somewhere other than `work/`,
such as another drive.
