"""FastAPI backend for website classification and activity summaries.

Run (from the repository root, with the venv active):

    python -m uvicorn server:app --app-dir website-tracking/api --host 127.0.0.1 --port 8000

Environment variables:
    SSM_ACTIVITY_DB     SQLite file for activity summaries
                        (default: website-tracking/data/activity.db)
    SSM_ALLOWED_ORIGINS extra comma-separated CORS origins
    SSM_MODEL_DIR       directory with bert_classifier.joblib / model_metadata.joblib
"""

from __future__ import annotations

import logging
import os
import re
import sys
from collections import OrderedDict
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator, model_validator

API_DIR = Path(__file__).resolve().parent
NLP_DIR = API_DIR.parent / "nlp-model"
sys.path.insert(0, str(NLP_DIR))
sys.path.insert(0, str(API_DIR))

import config  # noqa: E402  (nlp-model/config.py)
from activity_store import ActivityStore  # noqa: E402
from predict import WebsiteClassifier, extract_domain  # noqa: E402

log = logging.getLogger("ssm.api")

DEFAULT_DB = API_DIR.parent / "data" / "activity.db"
ACTIVITY_CATEGORIES = set(config.LABELS) | {"unclassified"}
DOMAIN_RE = re.compile(r"^[a-z0-9.-]{1,253}$")
SESSION_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
CACHE_SIZE = 512
MAX_BATCH = 50
DURATION_TOLERANCE_SECONDS = 2.0


def parse_utc(value: str) -> datetime:
    """Parse a timezone-aware ISO-8601 timestamp and convert it to UTC."""
    try:
        dt = datetime.fromisoformat(value.strip())
    except ValueError:
        raise ValueError("must be an ISO-8601 timestamp") from None
    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError("must include a timezone, e.g. 'Z' or '+05:30'")
    return dt.astimezone(timezone.utc)


def format_utc(dt: datetime) -> str:
    """UTC with millisecond precision, the same shape as JavaScript's toISOString().

    Keeping the extension's exact format means a re-sent segment produces the
    same started_at string and is recognised as a duplicate.
    """
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


# ------------------------------------------------------------------ schemas
class PageMetadata(BaseModel):
    title: str | None = Field(default=None, max_length=1000)
    description: str | None = Field(default=None, max_length=5000)
    url: str | None = Field(default=None, max_length=2048)


class BatchRequest(BaseModel):
    items: list[PageMetadata] = Field(min_length=1, max_length=MAX_BATCH)


class PredictionOut(BaseModel):
    category: str
    model_category: str | None
    confidence: float
    low_confidence: bool
    reason: str
    domain: str | None
    probabilities: dict[str, float]


class ActivityRecord(BaseModel):
    session_id: str
    domain: str
    category: str
    seconds: float = Field(gt=0, le=86400)
    started_at: str = Field(max_length=40)
    ended_at: str = Field(max_length=40)

    @field_validator("session_id")
    @classmethod
    def _session(cls, v: str) -> str:
        if not SESSION_RE.match(v):
            raise ValueError("session_id must be 1-64 chars of [A-Za-z0-9_-]")
        return v

    @field_validator("domain")
    @classmethod
    def _domain(cls, v: str) -> str:
        v = v.strip().lower()
        if not DOMAIN_RE.match(v):
            raise ValueError("domain must be a bare hostname")
        return v

    @field_validator("category")
    @classmethod
    def _category(cls, v: str) -> str:
        if v not in ACTIVITY_CATEGORIES:
            raise ValueError(f"category must be one of {sorted(ACTIVITY_CATEGORIES)}")
        return v

    @field_validator("started_at", "ended_at")
    @classmethod
    def _timestamp(cls, v: str) -> str:
        return format_utc(parse_utc(v))

    @model_validator(mode="after")
    def _interval(self) -> "ActivityRecord":
        span = (parse_utc(self.ended_at) - parse_utc(self.started_at)).total_seconds()
        if span <= 0:
            raise ValueError("ended_at must be later than started_at")
        if abs(self.seconds - span) > DURATION_TOLERANCE_SECONDS:
            raise ValueError(f"seconds ({self.seconds}) does not match the interval "
                             f"between started_at and ended_at ({span:.1f}s)")
        return self


class ActivityBatch(BaseModel):
    records: list[ActivityRecord] = Field(min_length=1, max_length=500)


# ------------------------------------------------------------------ app
def _default_classifier_factory():
    return WebsiteClassifier()


def create_app(
    classifier_factory: Callable | None = None,
    store: ActivityStore | None = None,
) -> FastAPI:
    factory = classifier_factory or _default_classifier_factory
    state: dict = {"classifier": None, "error": None, "cache": OrderedDict()}

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        state["store"] = store or ActivityStore(os.environ.get("SSM_ACTIVITY_DB", DEFAULT_DB))
        try:
            state["classifier"] = factory()
        except Exception as exc:  # keep the API up; report via /health
            log.exception("model failed to load")
            state["error"] = f"{type(exc).__name__}: {exc}"
        yield
        if store is None:
            state["store"].close()

    app = FastAPI(title="Smart Study Monitor – Website Tracking API", version="1.0.0", lifespan=lifespan)

    extra = [o.strip() for o in os.environ.get("SSM_ALLOWED_ORIGINS", "").split(",") if o.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^chrome-extension://[a-p]{32}$",
        allow_origins=["http://localhost:8501", "http://127.0.0.1:8501", *extra],
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type"],
    )

    def classifier():
        if state["classifier"] is None:
            raise HTTPException(503, detail=f"model not loaded: {state['error']}")
        return state["classifier"]

    def classify_items(items: list[PageMetadata]) -> list[dict]:
        clf = classifier()
        cache: OrderedDict = state["cache"]
        out: list[dict | None] = [None] * len(items)
        pending = []
        for i, item in enumerate(items):
            key = (item.title or "", item.description or "")
            if key in cache:
                cache.move_to_end(key)
                hit = dict(cache[key])
                hit["domain"] = extract_domain(item.url)
                out[i] = hit
            else:
                pending.append(i)
        if pending:
            preds = clf.predict_many([items[i].model_dump() for i in pending])
            for i, pred in zip(pending, preds):
                result = pred.to_dict()
                out[i] = result
                key = (items[i].title or "", items[i].description or "")
                cache[key] = result
                if len(cache) > CACHE_SIZE:
                    cache.popitem(last=False)
        return out

    @app.get("/health")
    def health():
        clf = state["classifier"]
        meta = getattr(clf, "metadata", {}) if clf else {}
        return {
            "status": "ok" if clf else "degraded",
            "model_loaded": clf is not None,
            "error": state["error"],
            "model_name": meta.get("model_name"),
            "labels": meta.get("labels"),
            "confidence_threshold": getattr(clf, "threshold", None),
            "trained_at": meta.get("trained_at"),
        }

    @app.post("/classify", response_model=PredictionOut)
    def classify(page: PageMetadata):
        return classify_items([page])[0]

    @app.post("/classify/batch", response_model=list[PredictionOut])
    def classify_batch(req: BatchRequest):
        return classify_items(req.items)

    @app.post("/activity")
    def add_activity(batch: ActivityBatch):
        # "stored" = newly inserted; segments already stored are skipped (idempotent retry).
        received = len(batch.records)
        stored = state["store"].add([r.model_dump() for r in batch.records])
        return {"stored": stored, "received": received, "duplicates": received - stored}

    @app.get("/activity/sessions")
    def list_sessions():
        return state["store"].sessions()

    @app.get("/activity/summary")
    def activity_summary(session_id: str | None = Query(default=None, max_length=64)):
        if session_id is not None and not SESSION_RE.match(session_id):
            raise HTTPException(422, detail="invalid session_id")
        return state["store"].summary(session_id)

    @app.delete("/activity/{session_id}")
    def delete_activity(session_id: str):
        if not SESSION_RE.match(session_id):
            raise HTTPException(422, detail="invalid session_id")
        return {"deleted": state["store"].delete_session(session_id)}

    return app


app = create_app()
