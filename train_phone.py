
from ultralytics import YOLO
from pathlib import Path
import torch

# Main project directory
PROJECT_DIR = Path(
    r"C:\Users\ADMIN\Desktop\Smart_Study_Monitor"
)

# Dataset configuration
DATASET = PROJECT_DIR / "datasets" / "phone_final" / "data.yaml"

# Pretrained YOLO11s model
MODEL = PROJECT_DIR / "yolo11s.pt"

# Where training results will be saved
OUTPUT = PROJECT_DIR / "runs" / "phone_training"

if not torch.cuda.is_available():
    raise RuntimeError("NVIDIA GPU is not available!")

print("GPU:", torch.cuda.get_device_name(0))
print("Dataset:", DATASET)
print("Model:", MODEL)

# Load pretrained weights
model = YOLO(str(MODEL))

# Fine-tune on the complete training dataset
model.train(
    data=str(DATASET),
    epochs=30,
    imgsz=416,
    batch=2,
    device=0,
    workers=0,
    patience=10,
    amp=True,
    fraction=1.0,
    project=str(OUTPUT),
    name="yolo11s_phone_v1",
    exist_ok=False,
    plots=True
)

print("Training completed!")
