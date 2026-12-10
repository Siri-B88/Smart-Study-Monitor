"""Final evaluation of the saved classifier on the untouched test split.

Writes reports/evaluation.json and reports/evaluation.md.
"""

from __future__ import annotations

import json
import sys
import time

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
)

import config
from embeddings import BertEncoder, encode_cached

BOOTSTRAP_ROUNDS = 2000


def group_bootstrap_ci(test: pd.DataFrame, pred: np.ndarray, seed: int = config.RANDOM_SEED):
    """95% CI for accuracy and macro F1, resampling whole groups."""
    rng = np.random.default_rng(seed)
    groups = test["group_id"].unique()
    idx_by_group = {g: np.flatnonzero(test["group_id"].to_numpy() == g) for g in groups}
    y = test["label"].to_numpy()
    accs, f1s = [], []
    for _ in range(BOOTSTRAP_ROUNDS):
        idx = np.concatenate([idx_by_group[g] for g in rng.choice(groups, len(groups))])
        accs.append(accuracy_score(y[idx], pred[idx]))
        f1s.append(f1_score(y[idx], pred[idx], average="macro", labels=list(config.LABELS), zero_division=0))
    pct = lambda a: [round(float(np.percentile(a, 2.5)), 3), round(float(np.percentile(a, 97.5)), 3)]
    return {"accuracy_95ci": pct(accs), "macro_f1_95ci": pct(f1s)}


def measure_latency(encoder, classifier, texts: list[str], repeats: int = 3) -> dict:
    """Single-request latency (one text at a time, BERT + classifier, CPU)."""
    encoder.encode([texts[0]])  # warm-up
    timings = []
    for _ in range(repeats):
        for t in texts:
            start = time.perf_counter()
            classifier.predict_proba(encoder.encode([t]))
            timings.append((time.perf_counter() - start) * 1000)
    return {
        "mean_ms": round(float(np.mean(timings)), 1),
        "p50_ms": round(float(np.percentile(timings, 50)), 1),
        "p95_ms": round(float(np.percentile(timings, 95)), 1),
        "device": str(encoder.device),
        "requests": len(timings),
    }


def main() -> int:
    test = pd.read_csv(config.SPLITS_DIR / "test.csv", dtype=str, keep_default_na=False)
    train = pd.read_csv(config.SPLITS_DIR / "train.csv", dtype=str, keep_default_na=False)
    classifier = joblib.load(config.CLASSIFIER_PATH)
    meta = joblib.load(config.METADATA_PATH)
    encoder = BertEncoder(meta["model_name"], meta["max_length"])
    labels = list(config.LABELS)

    X_test = encode_cached(encoder, test["text"].tolist())
    X_train = encode_cached(encoder, train["text"].tolist())
    proba = classifier.predict_proba(X_test)
    pred = classifier.classes_[proba.argmax(axis=1)]
    conf = proba.max(axis=1)
    y = test["label"].to_numpy()

    p, r, f, s = precision_recall_fscore_support(y, pred, labels=labels, zero_division=0)
    per_class = {
        lab: {"precision": round(float(p[i]), 3), "recall": round(float(r[i]), 3),
              "f1": round(float(f[i]), 3), "support": int(s[i])}
        for i, lab in enumerate(labels)
    }
    cm = confusion_matrix(y, pred, labels=labels)

    # Semantic leakage: nearest training neighbour of each test example.
    def unit(a):
        return a / np.linalg.norm(a, axis=1, keepdims=True)
    sims = unit(X_test) @ unit(X_train).T
    nn_sim = sims.max(axis=1)

    threshold = meta.get("confidence_threshold", 0.5)
    confident = conf >= threshold
    test = test.assign(predicted=pred, confidence=conf.round(3), nearest_train_cos=nn_sim.round(3))
    errors = test[test["label"] != test["predicted"]]

    by_source = {
        st: round(float((g["label"] == g["predicted"]).mean()), 3)
        for st, g in test.groupby("source_type")
    }
    artifact_kb = round(config.CLASSIFIER_PATH.stat().st_size / 1024, 1)

    results = {
        "test_examples": int(len(test)),
        "test_groups": int(test["group_id"].nunique()),
        "accuracy": round(float(accuracy_score(y, pred)), 3),
        "macro_f1": round(float(f1_score(y, pred, average="macro")), 3),
        "weighted_f1": round(float(f1_score(y, pred, average="weighted")), 3),
        **group_bootstrap_ci(test, pred),
        "per_class": per_class,
        "confusion_matrix": {"labels": labels, "rows_true_cols_pred": cm.tolist()},
        "accuracy_by_source_type": by_source,
        "confidence_threshold": threshold,
        "low_confidence_fraction": round(float((~confident).mean()), 3),
        "accuracy_when_confident": round(float((pred[confident] == y[confident]).mean()), 3) if confident.any() else None,
        "nearest_train_cosine": {
            "mean": round(float(nn_sim.mean()), 3),
            "max": round(float(nn_sim.max()), 3),
        },
        "misclassified": errors[["source_id", "text", "label", "predicted", "confidence", "source_type"]].to_dict("records"),
        "latency": measure_latency(encoder, classifier, test["text"].tolist()[:20]),
        "classifier_artifact_kb": artifact_kb,
        "bert_weights_note": "bert-base-uncased (~420 MB) is loaded from the Hugging Face cache, not stored in saved_models/",
    }

    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (config.REPORTS_DIR / "evaluation.json").write_text(json.dumps(results, indent=2))
    test.to_csv(config.REPORTS_DIR / "test_predictions.csv", index=False)

    print(json.dumps({k: v for k, v in results.items() if k != "misclassified"}, indent=2))
    print("\nMisclassified:")
    for e in results["misclassified"]:
        print(f"  [{e['label']} -> {e['predicted']} @ {e['confidence']}] {e['text']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
