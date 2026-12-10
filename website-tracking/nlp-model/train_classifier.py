"""Train Logistic Regression on frozen BERT embeddings (Approach 1).

* Uses dataset/processed/splits/train.csv only. The test split is never read here.
* Model selection: grouped stratified CV over the precomputed ``cv_fold`` column,
  scored by macro F1.
* The selected configuration is refit on the full training split and saved,
  together with metadata describing exactly how it was produced.

Run prepare_dataset.py first.
"""

from __future__ import annotations

import hashlib
import json
import platform
import shutil
import sys
from datetime import datetime, timezone
from itertools import product

import joblib
import numpy as np
import pandas as pd
import sklearn
import torch
import transformers
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

import config
from embeddings import BertEncoder, encode_cached

C_GRID = [0.01, 0.1, 1.0, 10.0, 100.0]
SCALE_GRID = [False, True]


def build_classifier(C: float, scale: bool):
    lr = LogisticRegression(
        C=C, max_iter=5000, class_weight="balanced", random_state=config.RANDOM_SEED
    )
    return make_pipeline(StandardScaler(), lr) if scale else make_pipeline(lr)


def grouped_cv(X: np.ndarray, y: np.ndarray, folds: np.ndarray) -> list[dict]:
    results = []
    for C, scale in product(C_GRID, SCALE_GRID):
        scores = []
        for fold in np.unique(folds):
            tr, va = folds != fold, folds == fold
            clf = build_classifier(C, scale).fit(X[tr], y[tr])
            scores.append(f1_score(y[va], clf.predict(X[va]), average="macro"))
        results.append({
            "C": C, "scale": scale,
            "macro_f1_mean": float(np.mean(scores)),
            "macro_f1_std": float(np.std(scores)),
            "fold_scores": [round(float(s), 4) for s in scores],
        })
    return results


THRESHOLD_GRID = [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7]
TARGET_CONFIDENT_ACCURACY = 0.95
DEFAULT_THRESHOLD = 0.5


def choose_confidence_threshold(X, y, folds, C, scale) -> tuple[float, list[dict]]:
    """Pick the lowest max-probability threshold whose out-of-fold accuracy on
    predictions above it reaches TARGET_CONFIDENT_ACCURACY.

    Logistic-regression probabilities are not calibrated; this threshold only
    flags predictions as low-confidence. It is derived from training data only.
    """
    max_prob = np.zeros(len(y))
    correct = np.zeros(len(y), dtype=bool)
    for fold in np.unique(folds):
        tr, va = folds != fold, folds == fold
        clf = build_classifier(C, scale).fit(X[tr], y[tr])
        proba = clf.predict_proba(X[va])
        max_prob[va] = proba.max(axis=1)
        correct[va] = clf.classes_[proba.argmax(axis=1)] == y[va]
    table = []
    for t in THRESHOLD_GRID:
        keep = max_prob >= t
        table.append({
            "threshold": t,
            "coverage": round(float(keep.mean()), 4),
            "accuracy_above": round(float(correct[keep].mean()), 4) if keep.any() else None,
        })
    for row in table:
        if row["accuracy_above"] is not None and row["accuracy_above"] >= TARGET_CONFIDENT_ACCURACY:
            return row["threshold"], table
    return DEFAULT_THRESHOLD, table


def archive_existing_artifacts() -> None:
    if not config.CLASSIFIER_PATH.exists():
        return
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    dest = config.SAVED_MODELS_DIR / "archive" / stamp
    dest.mkdir(parents=True, exist_ok=True)
    for path in (config.CLASSIFIER_PATH, config.METADATA_PATH):
        if path.exists():
            shutil.copy2(path, dest / path.name)
    print(f"Archived previous artifacts to {dest.relative_to(config.BASE_DIR)}")


def main() -> int:
    train_path = config.SPLITS_DIR / "train.csv"
    if not train_path.exists():
        print("train.csv not found; run prepare_dataset.py first")
        return 1
    train = pd.read_csv(train_path, dtype=str, keep_default_na=False)
    y = train["label"].to_numpy()
    folds = train["cv_fold"].astype(int).to_numpy()
    print(f"Training examples: {len(train)}  groups: {train['group_id'].nunique()}")

    encoder = BertEncoder()
    assert encoder.is_frozen(), "BERT must be frozen"
    X = encode_cached(encoder, train["text"].tolist())
    print(f"Embeddings: {X.shape} (frozen {encoder.model_name}, {config.POOLING})")

    results = grouped_cv(X, y, folds)
    results.sort(key=lambda r: (-r["macro_f1_mean"], r["macro_f1_std"], r["C"]))
    print("\nGrouped CV (macro F1):")
    for r in results:
        print(f"  C={r['C']:<7} scale={str(r['scale']):<5} "
              f"{r['macro_f1_mean']:.3f} ± {r['macro_f1_std']:.3f}")
    best = results[0]
    print(f"\nSelected: C={best['C']} scale={best['scale']}")

    threshold, threshold_table = choose_confidence_threshold(
        X, y, folds, best["C"], best["scale"]
    )
    print(f"Low-confidence threshold (from out-of-fold predictions): {threshold}")

    classifier = build_classifier(best["C"], best["scale"]).fit(X, y)

    archive_existing_artifacts()
    config.SAVED_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(classifier, config.CLASSIFIER_PATH)

    split_meta = json.loads((config.SPLITS_DIR / "split_metadata.json").read_text())
    metadata = {
        # Keys kept from the original metadata for backward compatibility.
        "model_name": encoder.model_name,
        "labels": classifier.classes_.tolist(),
        "pooling": config.POOLING,
        # Added in Phase 3.
        "max_length": encoder.max_length,
        "embedding_dim": encoder.dimension,
        "bert_frozen": True,
        "classifier": "LogisticRegression(class_weight=balanced)",
        "selected_params": {"C": best["C"], "standard_scaler": best["scale"]},
        "cv_results": results,
        "confidence_threshold": threshold,
        "confidence_threshold_table": threshold_table,
        "confidence_note": "max predicted probability; uncalibrated, flags low-confidence only",
        "train_examples": int(len(train)),
        "train_groups": int(train["group_id"].nunique()),
        "train_sha256": hashlib.sha256(train_path.read_bytes()).hexdigest(),
        "master_sha256": split_meta["master_sha256"],
        "random_seed": config.RANDOM_SEED,
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "versions": {
            "python": platform.python_version(),
            "torch": torch.__version__,
            "transformers": transformers.__version__,
            "scikit-learn": sklearn.__version__,
        },
    }
    joblib.dump(metadata, config.METADATA_PATH)
    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (config.REPORTS_DIR / "training.json").write_text(json.dumps(metadata, indent=2))
    print(f"Saved classifier and metadata to {config.SAVED_MODELS_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
