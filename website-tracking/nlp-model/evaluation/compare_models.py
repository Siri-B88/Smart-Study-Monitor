"""Compare the archived (old) and active (new) classifiers on a manual eval set.

Read-only: loads both artifacts, never writes to saved_models/ or dataset/.
Outputs go to evaluation/results_<stamp>/.

    python evaluation/compare_models.py
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score,
                             precision_recall_fscore_support)
from sklearn.metrics.pairwise import cosine_similarity

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import config  # noqa: E402
import dataset_tools as dt  # noqa: E402
from embeddings import BertEncoder  # noqa: E402
from predict import WebsiteClassifier, build_text  # noqa: E402

EVAL_FILE = HERE / "realistic_titles_eval_20261210.csv"
OUT_DIR = HERE / "results_20261210"
MODELS = {
    "old": config.SAVED_MODELS_DIR / "archive" / "20261210_152246",
    "new": config.SAVED_MODELS_DIR,
}
THRESHOLDS = [0.0, 0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60]
LABELS = list(config.LABELS)


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def artifact_hashes() -> dict:
    return {name: {f: sha(d / f) for f in ("bert_classifier.joblib", "model_metadata.joblib")}
            for name, d in MODELS.items()}


def apply_threshold(proba: np.ndarray, labels: list[str], t: float) -> list[str]:
    """Same rule as WebsiteClassifier.predict_many: max prob < t -> uncertain."""
    best = proba.argmax(axis=1)
    conf = proba.max(axis=1)
    return ["uncertain" if c < t else labels[b] for b, c in zip(best, conf)]


def metrics(y_true, y_pred) -> dict:
    p, r, f, s = precision_recall_fscore_support(y_true, y_pred, labels=LABELS, zero_division=0)
    return {
        "n": len(y_true),
        "accuracy": round(accuracy_score(y_true, y_pred), 3),
        "macro_f1": round(f1_score(y_true, y_pred, labels=LABELS, average="macro", zero_division=0), 3),
        "per_class": {l: {"precision": round(p[i], 3), "recall": round(r[i], 3),
                          "f1": round(f[i], 3), "support": int(s[i])} for i, l in enumerate(LABELS)},
        "confusion": confusion_matrix(y_true, y_pred, labels=LABELS).tolist(),
        "uncertain_predictions": int(sum(x == "uncertain" for x in y_pred)),
    }


def describe_model(name: str, clf: WebsiteClassifier) -> dict:
    md = clf.metadata
    steps = [type(s).__name__ for s in clf.classifier.steps] if hasattr(clf.classifier, "steps") else []
    lr = clf.classifier.steps[-1][1] if steps else clf.classifier
    return {
        "dir": str(MODELS[name].relative_to(config.BASE_DIR)),
        "pipeline_steps": [s[0] for s in clf.classifier.steps] if steps else [type(clf.classifier).__name__],
        "C": float(lr.C), "class_weight": lr.class_weight,
        "labels": clf.labels, "threshold": clf.threshold,
        "model_name": md.get("model_name"), "pooling": md.get("pooling"), "max_length": md.get("max_length"),
        "train_examples": md.get("train_examples"), "train_groups": md.get("train_groups"),
        "master_sha256": md.get("master_sha256"), "train_sha256": md.get("train_sha256"),
        "trained_at": md.get("trained_at"), "selected_params": md.get("selected_params"),
        "best_cv_macro_f1": round(max(r["macro_f1_mean"] for r in md.get("cv_results", [{"macro_f1_mean": float("nan")}])), 3),
        "versions": md.get("versions"),
    }


def main() -> int:
    before = artifact_hashes()
    ev = pd.read_csv(EVAL_FILE, dtype=str, keep_default_na=False)
    ev["boundary"] = ev["boundary"].str.lower() == "true"
    assert set(ev["label"]) == set(LABELS) and ev["eval_id"].is_unique

    # Overlap with the training master: exact (normalized) and char n-gram similarity.
    master = pd.read_csv(config.MASTER_FILE, dtype=str, keep_default_na=False)
    m_norm = set(master["text"].map(dt.normalize_text))
    ev["exact_in_master"] = ev["text"].map(dt.normalize_text).isin(m_norm)
    vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)).fit(
        list(master["text"].map(dt.normalize_text)) + list(ev["text"].map(dt.normalize_text)))
    sim = cosine_similarity(vec.transform(ev["text"].map(dt.normalize_text)),
                            vec.transform(master["text"].map(dt.normalize_text)))
    ev["max_char_sim_to_master"] = sim.max(axis=1).round(3)
    ev["nearest_master_text"] = [master["text"].iloc[i] for i in sim.argmax(axis=1)]
    ev["near_dup"] = ev["max_char_sim_to_master"] >= dt.NEAR_DUP_FAIL

    encoder = BertEncoder()
    texts = [build_text(t) for t in ev["text"]]
    X = encoder.encode(texts)

    models, probas = {}, {}
    for name, d in MODELS.items():
        clf = WebsiteClassifier(model_dir=d, encoder=encoder)
        models[name] = clf
        probas[name] = clf.classifier.predict_proba(X)
        # Cross-check the threshold replication against the real pipeline.
        real = [p.category for p in clf.predict_many([{"title": t} for t in ev["text"]])]
        mine = apply_threshold(probas[name], clf.labels, clf.threshold)
        assert real == mine, f"{name}: threshold replication differs from predict_many"
        ev[f"{name}_argmax"] = [clf.labels[i] for i in probas[name].argmax(axis=1)]
        ev[f"{name}_conf"] = probas[name].max(axis=1).round(3)
        ev[f"{name}_pred"] = real

    subsets = {
        "all": np.ones(len(ev), bool),
        "clear_only": ~ev["boundary"].to_numpy(),
        "no_training_overlap": ~(ev["exact_in_master"] | ev["near_dup"]).to_numpy(),
    }
    results = {"eval_file": EVAL_FILE.name, "n_examples": len(ev),
               "label_counts": ev["label"].value_counts().reindex(LABELS).to_dict(),
               "boundary_examples": int(ev["boundary"].sum()),
               "exact_in_master": ev.loc[ev["exact_in_master"], "text"].tolist(),
               "near_dup_ge_0.85": ev.loc[ev["near_dup"], ["text", "nearest_master_text", "max_char_sim_to_master"]].values.tolist(),
               "models": {n: describe_model(n, c) for n, c in models.items()},
               "native": {}, "sweep": {}}
    y = ev["label"].to_numpy()
    for name, clf in models.items():
        results["native"][name] = {s: metrics(y[m], np.array(ev[f"{name}_pred"])[m]) for s, m in subsets.items()}
        results["sweep"][name] = {}
        for t in THRESHOLDS:
            pred = np.array(apply_threshold(probas[name], clf.labels, t))
            results["sweep"][name][str(t)] = {s: metrics(y[m], pred[m]) for s, m in subsets.items()}
            ev[f"{name}_t{t:.2f}"] = pred

    OUT_DIR.mkdir(exist_ok=True)
    ev.to_csv(OUT_DIR / "predictions.csv", index=False, lineterminator="\n")
    after = artifact_hashes()
    results["artifact_sha256_before"] = before
    results["artifacts_unchanged"] = before == after
    (OUT_DIR / "metrics.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps({"artifacts_unchanged": before == after, "out": str(OUT_DIR)}))
    return 0 if before == after else 1


if __name__ == "__main__":
    sys.exit(main())
