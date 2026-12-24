"""Turn trained.pth into the ONNX file the vehicle counter uses, and check the two agree.

    python export_onnx.py [output.onnx]
"""
import sys

import cv2
import numpy as np
import torch

from common import HEIGHT, WIDTH, WORK, build_model

output = sys.argv[1] if len(sys.argv) > 1 else str(WORK / 'indian_vehicles_yolox_s.onnx')
model = build_model()
model.load_state_dict(torch.load(WORK / 'trained.pth', map_location='cpu', weights_only=True))
model.eval()
model.head.decode_in_inference = False   # the counter turns the raw output into boxes itself

# A fixed size: OpenCV 4.11 can't load this model with a flexible one, yet still runs it sideways
torch.onnx.export(model, torch.zeros(1, 3, HEIGHT, WIDTH), output, dynamo=False, opset_version=12,
                  input_names=['input'], output_names=['output'])

net = cv2.dnn.readNet(output)
for height, width in ((HEIGHT, WIDTH), (WIDTH, HEIGHT)):
    pixels = torch.rand(1, 3, height, width) * 255
    net.setInput(pixels.numpy())
    with torch.no_grad():
        difference = np.abs(net.forward() - model(pixels).numpy()).max()
    if difference > 0.01:
        sys.exit(f'The ONNX file gives different answers at {width}x{height} (by {difference:.3f}).')
print('Saved', output)
