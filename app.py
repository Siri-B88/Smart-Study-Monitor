
import pygame
import time
import cv2
from ultralytics import YOLO

# Initialize audio
pygame.mixer.init()

# Load phone warning audio
phone_audio = pygame.mixer.Sound("paudio.mp3")

# Prevent repeated audio warnings
last_phone_alert = 0
PHONE_COOLDOWN = 15

# Load original pretrained YOLO11s model
model = YOLO("yolo11s.pt")

# Open webcam
camera = cv2.VideoCapture(0)

if not camera.isOpened():
    raise RuntimeError("Cannot open webcam")

print("Smart Study Monitor started!")
print("Press Q to quit.")

try:
    while True:
        success, frame = camera.read()

        if not success:
            print("Failed to read webcam frame")
            break

        # Detect mobile phones (COCO class 67)
        results = model.predict(
            source=frame,
            classes=[67],
            conf=0.25,
            imgsz=416,
            device=0,
            verbose=False
        )

        # Draw detection boxes
        annotated_frame = results[0].plot()

        # Check if a phone is detected
        phone_detected = len(results[0].boxes) > 0

        current_time = time.monotonic()

        if phone_detected:
            # Display warning
            cv2.putText(
                annotated_frame,
                "PUT THE PHONE AWAY!",
                (20, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 0, 255),
                2
            )

            # Play audio with a cooldown
            if current_time - last_phone_alert >= PHONE_COOLDOWN:
                phone_audio.play()
                last_phone_alert = current_time

        # Display webcam feed
        cv2.imshow("Smart Study Monitor", annotated_frame)

        # Press Q to exit
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

finally:
    camera.release()
    cv2.destroyAllWindows()
    pygame.mixer.quit()

print("Smart Study Monitor stopped.")
