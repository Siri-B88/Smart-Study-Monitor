
from threading import Lock
from time import perf_counter

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from website_classifier.predict import WebsiteClassifier


# ==========================================
# BERT MODEL CONFIGURATION
# ==========================================

classifier = None

classifier_lock = Lock()


# ==========================================
# LOAD TRAINED CLASSIFIER
# ==========================================

def get_classifier():

    global classifier

    if classifier is None:

        print("=" * 50)
        print("Loading website classifier")
        print("Model: Frozen BERT + Logistic Regression")
        print("Device: CPU")

        classifier = WebsiteClassifier()

        print("Labels:", classifier.labels)
        print("Threshold:", classifier.threshold)
        print("Website classifier ready")
        print("=" * 50)

    return classifier


# ==========================================
# REQUEST SCHEMA
# ==========================================

class WebsiteClassificationRequest(BaseModel):

    title: str = Field(
        default="",
        max_length=300
    )

    description: str = Field(
        default="",
        max_length=500
    )


# ==========================================
# WEBSITE CLASSIFICATION ROUTER
# ==========================================

def build_website_router(require_student):

    router = APIRouter(
        prefix="/website",
        tags=["Website Classification"]
    )


    # ======================================
    # MODEL STATUS
    # ======================================

    @router.get("/status")
    def website_status(
        student=Depends(require_student)
    ):

        return {

            "available": True,

            "model_loaded": classifier is not None,

            "model": "Frozen BERT + Logistic Regression",

            "device": "CPU",

            "categories": [

                "educational",

                "entertainment",

                "focus_support",

                "uncertain"

            ]

        }


    # ======================================
    # CLASSIFY STUDENT-SELECTED PUBLIC CONTENT
    # ======================================

    @router.post("/classify")
    def classify_website(

        payload: WebsiteClassificationRequest,

        student=Depends(require_student)

    ):

        if not (
            payload.title.strip() or
            payload.description.strip()
        ):

            raise HTTPException(
                status_code=400,
                detail="Enter a title or description."
            )

        started_at = perf_counter()

        try:

            with classifier_lock:

                model = get_classifier()

                inference_start = perf_counter()

                prediction = model.predict(

                    title=payload.title,

                    description=payload.description

                )

                inference_ms = (
                    perf_counter() - inference_start
                ) * 1000

            total_ms = (
                perf_counter() - started_at
            ) * 1000

            result = prediction.to_dict()

            result.pop("domain", None)

            return {

                **result,

                "model": (
                    "Frozen BERT + Logistic Regression"
                ),

                "device": "CPU",

                "inference_ms": round(
                    inference_ms, 2
                ),

                "processing_ms": round(
                    total_ms, 2
                ),

                "confidence_threshold":
                    model.threshold,

                "stored": False

            }

        except Exception as exc:

            print(
                "Website classification error:",
                type(exc).__name__
            )

            raise HTTPException(

                status_code=503,

                detail=(
                    "Website classifier is unavailable. "
                    "Check the backend configuration."
                )

            ) from exc

    return router
