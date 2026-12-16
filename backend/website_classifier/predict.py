"""Website category prediction with frozen BERT + Logistic Regression.

Usage as a library:

    from predict import WebsiteClassifier
    clf = WebsiteClassifier()           # loads BERT + classifier once
    clf.predict(title="Pomodoro timer", description="", url="https://example.com/x")

Usage from the command line (prints predictions for example inputs or args):

    python predict.py
    python predict.py "Calculus lecture notes" "Funny cat videos"

Only the title and description are given to the model. The URL is reduced to
its hostname, which is returned for domain-level accounting but not used for
classification (label guideline: do not infer a category from a site name).
"""

from __future__ import annotations

import re
import sys
from dataclasses import asdict, dataclass, field
from urllib.parse import urlsplit

import joblib

from . import config
from .embeddings import BertEncoder

MAX_TITLE_CHARS = 300
MAX_DESCRIPTION_CHARS = 500
FALLBACK_LABEL = "uncertain"


@dataclass
class Prediction:
    category: str                 # final decision (uncertain if low confidence)
    model_category: str | None    # raw arg-max of the classifier
    confidence: float             # max class probability (uncalibrated)
    low_confidence: bool
    reason: str                   # "model" | "low_confidence" | "no_metadata"
    domain: str | None
    probabilities: dict[str, float] = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)


def _clean(value: object, limit: int) -> str:
    if value is None:
        return ""
    text = re.sub(r"\s+", " ", str(value)).strip()
    return text[:limit]


def build_text(title: object = None, description: object = None) -> str:
    """Combine page metadata into the single text the model was trained on."""
    parts = [_clean(title, MAX_TITLE_CHARS), _clean(description, MAX_DESCRIPTION_CHARS)]
    parts = [p for p in parts if p]
    if len(parts) == 2 and parts[1].lower() == parts[0].lower():
        parts = parts[:1]
    return " - ".join(parts)


def extract_domain(url: object) -> str | None:
    """Return the lower-cased hostname of a URL, or None if not parseable."""
    if not url:
        return None
    raw = str(url).strip()
    if "://" not in raw:
        raw = "http://" + raw
    try:
        host = urlsplit(raw).hostname
    except ValueError:
        return None
    if not host:
        return None
    return host[4:] if host.startswith("www.") else host


class WebsiteClassifier:
    def __init__(self, model_dir=None, encoder: BertEncoder | None = None) -> None:
        model_dir = config.SAVED_MODELS_DIR if model_dir is None else model_dir
        classifier_path = model_dir / config.CLASSIFIER_PATH.name
        metadata_path = model_dir / config.METADATA_PATH.name
        for path in (classifier_path, metadata_path):
            if not path.exists():
                raise FileNotFoundError(
                    f"Model artifact missing: {path}. Run train_classifier.py first."
                )
        self.classifier = joblib.load(classifier_path)
        self.metadata = joblib.load(metadata_path)

        labels = list(self.classifier.classes_)
        if labels != list(self.metadata["labels"]):
            raise ValueError("classifier labels do not match saved metadata")
        if self.metadata.get("pooling") != config.POOLING:
            raise ValueError(f"unsupported pooling {self.metadata.get('pooling')!r}")

        self.labels = labels
        self.threshold = float(self.metadata.get("confidence_threshold", 0.5))
        self.encoder = encoder or BertEncoder(
            self.metadata["model_name"],
            self.metadata.get("max_length", config.MAX_LENGTH),
        )
        if not self.encoder.is_frozen():
            raise RuntimeError("BERT encoder must be frozen")

    def predict(self, title=None, description=None, url=None) -> Prediction:
        return self.predict_many([{"title": title, "description": description, "url": url}])[0]

    def predict_text(self, text: str) -> Prediction:
        return self.predict(title=text)

    def predict_many(self, items: list[dict]) -> list[Prediction]:
        texts = [build_text(i.get("title"), i.get("description")) for i in items]
        domains = [extract_domain(i.get("url")) for i in items]
        to_encode = [t for t in texts if t]
        proba_rows = iter(
            self.classifier.predict_proba(self.encoder.encode(to_encode)) if to_encode else []
        )

        results = []
        for text, domain in zip(texts, domains):
            if not text:
                results.append(Prediction(
                    category=FALLBACK_LABEL, model_category=None, confidence=0.0,
                    low_confidence=True, reason="no_metadata", domain=domain,
                    probabilities={},
                ))
                continue
            proba = next(proba_rows)
            best = int(proba.argmax())
            confidence = float(proba[best])
            low = confidence < self.threshold
            results.append(Prediction(
                category=FALLBACK_LABEL if low else self.labels[best],
                model_category=self.labels[best],
                confidence=round(confidence, 4),
                low_confidence=low,
                reason="low_confidence" if low else "model",
                domain=domain,
                probabilities={l: round(float(p), 4) for l, p in zip(self.labels, proba)},
            ))
        return results


EXAMPLES = [
    "Complete Python programming course",
    "Funny cat videos and comedy",
    "Online Pomodoro study timer",
    "Latest celebrity gossip",
    "Advanced machine learning lecture",
    "Daily student task planner",
    "Random webpage with unknown content",
    "Football highlights and match reactions",
]


def main(argv: list[str]) -> int:
    clf = WebsiteClassifier()
    for text in argv or EXAMPLES:
        p = clf.predict_text(text)
        flag = " (low confidence)" if p.low_confidence else ""
        print(f"{text!r}\n  -> {p.category}{flag}  confidence={p.confidence:.2%}")
        for label, prob in p.probabilities.items():
            print(f"     {label:<14} {prob:.2%}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
