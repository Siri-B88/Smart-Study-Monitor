"""Pure analytics over activity records (no Streamlit, easy to test).

Category roles:
    study       = educational + focus_support
    distraction = entertainment
    neutral     = uncertain + unclassified
"""

from __future__ import annotations

from dataclasses import dataclass

STUDY = ("educational", "focus_support")
DISTRACTION = ("entertainment",)
NEUTRAL = ("uncertain", "unclassified")
CATEGORY_ORDER = ("educational", "focus_support", "entertainment", "uncertain", "unclassified")
CATEGORY_LABELS = {
    "educational": "Educational",
    "focus_support": "Focus support",
    "entertainment": "Entertainment",
    "uncertain": "Uncertain",
    "unclassified": "Unclassified",
}


@dataclass(frozen=True)
class SessionStats:
    total_seconds: float
    study_seconds: float
    distraction_seconds: float
    neutral_seconds: float
    focus_ratio: float | None      # study / (study + distraction); None if both 0
    distraction_events: int        # entertainment visits (records), >= 1s each
    longest_distraction_seconds: float


def session_stats(by_category: dict[str, float], records: list[dict] | None = None) -> SessionStats:
    study = sum(by_category.get(c, 0.0) for c in STUDY)
    distraction = sum(by_category.get(c, 0.0) for c in DISTRACTION)
    neutral = sum(by_category.get(c, 0.0) for c in NEUTRAL)
    events = [r for r in (records or []) if r["category"] in DISTRACTION]
    denom = study + distraction
    return SessionStats(
        total_seconds=round(study + distraction + neutral, 1),
        study_seconds=round(study, 1),
        distraction_seconds=round(distraction, 1),
        neutral_seconds=round(neutral, 1),
        focus_ratio=round(study / denom, 3) if denom else None,
        distraction_events=len(events),
        longest_distraction_seconds=round(max((r["seconds"] for r in events), default=0.0), 1),
    )


def category_rows(by_category: dict[str, float]) -> list[dict]:
    """Rows in a fixed category order (colour follows the category, not rank)."""
    return [
        {"category": c, "label": CATEGORY_LABELS[c], "seconds": round(by_category.get(c, 0.0), 1)}
        for c in CATEGORY_ORDER
        if by_category.get(c, 0.0) > 0
    ]


def format_duration(seconds: float) -> str:
    s = int(round(seconds))
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    if h:
        return f"{h}h {m:02d}m"
    if m:
        return f"{m}m {sec:02d}s"
    return f"{sec}s"
