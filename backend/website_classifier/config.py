"""Shared configuration for the website-classification NLP module.

All paths are derived from this file's location so the module works from any
working directory. A few values can be overridden with environment variables
(documented in README.md) without editing code.
"""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

DATASET_DIR = BASE_DIR / "dataset"
RAW_DIR = DATASET_DIR / "raw"
PROCESSED_DIR = DATASET_DIR / "processed"
SPLITS_DIR = PROCESSED_DIR / "splits"
BACKUP_DIR = DATASET_DIR / "backups"
REVIEW_LOG = DATASET_DIR / "reviews" / "review_log.csv"
SOURCES_FILE = DATASET_DIR / "sources.csv"
MASTER_FILE = PROCESSED_DIR / "master_dataset.csv"

SAVED_MODELS_DIR = Path(
    os.environ.get("SSM_MODEL_DIR", BASE_DIR / "saved_models")
)
CLASSIFIER_PATH = SAVED_MODELS_DIR / "bert_classifier.joblib"
METADATA_PATH = SAVED_MODELS_DIR / "model_metadata.joblib"
EMBEDDING_CACHE_DIR = BASE_DIR / "cache" / "embeddings"
REPORTS_DIR = BASE_DIR / "reports"

# ---------------------------------------------------------------- taxonomy
LABELS: tuple[str, ...] = (
    "educational",
    "entertainment",
    "focus_support",
    "uncertain",
)

# Raw sub-directory name == source_type of every record inside it.
SOURCE_TYPES: tuple[str, ...] = ("public", "manual", "synthetic")

REQUIRED_COLUMNS: list[str] = [
    "text",
    "label",
    "source_type",
    "source_name",
    "source_id",
    "group_id",
    "reviewed",
]

# ---------------------------------------------------------------- model
BERT_MODEL_NAME = os.environ.get(
    "SSM_BERT_MODEL", "google-bert/bert-base-uncased"
)
MAX_LENGTH = 128
POOLING = "attention_mask_mean"
RANDOM_SEED = 42
