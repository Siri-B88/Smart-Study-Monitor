
from pathlib import Path
from threading import Lock
from time import perf_counter

import cv2
import numpy as np
import torch

from ultralytics import YOLO
from ultralytics.cfg import DEFAULT_CFG_DICT


# ==========================================
# CONFIGURATION
# ==========================================

ROOT_DIR = Path(__file__).resolve().parent.parent

MODEL_PATH = ROOT_DIR / "yolo11s.pt"

PHONE_CLASS = 67

CONFIDENCE = 0.25

IOU_THRESHOLD = 0.45

CUDA_AVAILABLE = torch.cuda.is_available()

DEVICE = 0 if CUDA_AVAILABLE else "cpu"

IMAGE_SIZE = 640 if CUDA_AVAILABLE else 416

USE_FP16 = CUDA_AVAILABLE

MAX_DETECTIONS = 10

WARMUP_ROUNDS = 3

model = None

model_lock = Lock()


# ==========================================
# GPU OPTIMIZATION
# ==========================================

if CUDA_AVAILABLE:

    torch.backends.cudnn.benchmark = False


# ==========================================
# PREDICTION CONFIGURATION
# ==========================================

def prediction_options():

    options = {

        "classes": [PHONE_CLASS],

        "conf": CONFIDENCE,

        "iou": IOU_THRESHOLD,

        "imgsz": IMAGE_SIZE,

        "device": DEVICE,

        "max_det": MAX_DETECTIONS,

        "augment": False,

        "verbose": False,

        "save": False

    }

    # Support different Ultralytics versions.

    if "quantize" in DEFAULT_CFG_DICT:

        options["quantize"] = (
            16 if USE_FP16 else 32
        )

    else:

        options["half"] = USE_FP16

    return options


# ==========================================
# LOAD AND WARM UP YOLO
# ==========================================

def load_model():

    global model

    if model is not None:

        return model

    if not MODEL_PATH.exists():

        raise RuntimeError(
            f"YOLO model not found: {MODEL_PATH}"
        )

    print("=" * 50)
    print("INITIALIZING YOLO11s")
    print("Model:", MODEL_PATH)

    print(
        "Device:",
        torch.cuda.get_device_name(0)
        if CUDA_AVAILABLE else "CPU"
    )

    print(
        "Precision:",
        "FP16" if USE_FP16 else "FP32"
    )

    print("Image size:", IMAGE_SIZE)
    print("Confidence:", CONFIDENCE)

    detector = YOLO(str(MODEL_PATH))

    # Match the usual camera aspect ratio.

    dummy_frame = np.zeros(
        (720, 1280, 3),
        dtype=np.uint8
    )

    print("Warming up YOLO...")

    options = prediction_options()

    for index in range(WARMUP_ROUNDS):

        start = perf_counter()

        with torch.inference_mode():

            detector.predict(
                source=dummy_frame,
                **options
            )

        if CUDA_AVAILABLE:

            torch.cuda.synchronize()

        elapsed = (
            perf_counter() - start
        ) * 1000

        print(
            f"Warm-up {index + 1}: "
            f"{elapsed:.2f} ms"
        )

    model = detector

    print("YOLO MODEL READY")
    print("=" * 50)

    return model


# ==========================================
# NORMALIZE BOUNDING BOX COORDINATES
# ==========================================

def normalize(value, dimension):

    return float(
        max(
            0.0,
            min(1.0, value / dimension)
        )
    )


# ==========================================
# DETECT MOBILE PHONE
# ==========================================

def detect_phone(image_bytes):

    start_time = perf_counter()

    if not image_bytes:

        raise ValueError("Empty image received")

    # Decode JPEG image.

    image_array = np.frombuffer(
        image_bytes,
        dtype=np.uint8
    )

    frame = cv2.imdecode(
        image_array,
        cv2.IMREAD_COLOR
    )

    if frame is None:

        raise ValueError("Invalid image")

    height, width = frame.shape[:2]

    if width > 1920 or height > 1080:

        raise ValueError(
            "Image resolution is too large"
        )

    decode_ms = (
        perf_counter() - start_time
    ) * 1000

    detections = []

    lock_start = perf_counter()


    # ======================================
    # GPU INFERENCE
    # ======================================

    with model_lock:

        queue_ms = (
            perf_counter() - lock_start
        ) * 1000

        detector = load_model()

        inference_start = perf_counter()

        with torch.inference_mode():

            results = detector.predict(

                source=frame,

                **prediction_options()

            )

        if results:

            boxes = results[0].boxes

            if boxes is not None and len(boxes) > 0:

                # Transfer coordinates and confidence
                # from GPU to CPU in a single operation.

                combined = torch.cat(

                    (
                        boxes.xyxy,
                        boxes.conf.unsqueeze(1)
                    ),

                    dim=1

                ).detach().cpu().tolist()


                for row in combined:

                    x1, y1, x2, y2, confidence = row

                    detections.append({

                        "label": "Mobile phone",

                        "confidence": round(
                            float(confidence),
                            4
                        ),

                        "x1": normalize(x1, width),

                        "y1": normalize(y1, height),

                        "x2": normalize(x2, width),

                        "y2": normalize(y2, height)

                    })

        if CUDA_AVAILABLE:

            torch.cuda.synchronize()

        inference_ms = (
            perf_counter() - inference_start
        ) * 1000


    # Highest-confidence detection first.

    detections.sort(

        key=lambda item: item["confidence"],

        reverse=True

    )

    total_ms = (
        perf_counter() - start_time
    ) * 1000


    # ======================================
    # RETURN DETECTION RESPONSE
    # ======================================

    return {

        "phone_detected": len(detections) > 0,

        "detections": detections,

        "device": (
            "CUDA" if CUDA_AVAILABLE else "CPU"
        ),

        "precision": (
            "FP16" if USE_FP16 else "FP32"
        ),

        "model": "YOLO11s",

        "frame_width": width,

        "frame_height": height,

        "decode_ms": round(decode_ms, 2),

        "queue_ms": round(queue_ms, 2),

        "inference_ms": round(inference_ms, 2),

        "processing_ms": round(total_ms, 2),

        "image_size": IMAGE_SIZE,

        "confidence_threshold": CONFIDENCE

    }
