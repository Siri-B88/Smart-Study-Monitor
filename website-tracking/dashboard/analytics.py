"""Pure analytics over activity records (no Streamlit, easy to test).

Category roles:
    study       = educational + focus_support
    distraction = entertainment
    neutral     = uncertain + unclassified

Visits: the extension splits a long page visit into one record per minute
(heartbeat), so visit counts merge back-to-back records of the same session,
domain and category (gap <= VISIT_GAP_SECONDS) before counting.

Time zones: timestamps are stored in UTC. Display and calendar-date helpers
convert to the machine's local time zone unless one is passed in.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timezone, tzinfo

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
VISIT_GAP_SECONDS = 2.0


@dataclass(frozen=True)
class SessionStats:
    total_seconds: float
    study_seconds: float
    distraction_seconds: float
    neutral_seconds: float
    focus_ratio: float | None      # study / (study + distraction); None if both 0
    distraction_events: int        # entertainment visits (merged records)
    longest_distraction_seconds: float   # longest single entertainment visit


# ------------------------------------------------------------------ time
def parse_utc(ts: str) -> datetime:
    """Parse a stored timestamp; naive values are treated as UTC."""
    dt = datetime.fromisoformat(ts.strip())
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def to_local(ts: str, tz: tzinfo | None = None) -> datetime:
    """Stored UTC timestamp -> aware datetime in `tz` (default: this machine's zone)."""
    dt = parse_utc(ts)
    return dt.astimezone(tz) if tz else dt.astimezone()


def local_date(ts: str, tz: tzinfo | None = None) -> date:
    """Calendar date in local time (use this for any daily grouping)."""
    return to_local(ts, tz).date()


def format_local(ts: str, tz: tzinfo | None = None) -> str:
    return to_local(ts, tz).strftime("%Y-%m-%d %H:%M")


def utc_offset_label(tz: tzinfo | None = None, when: datetime | None = None) -> str:
    """'UTC+05:30' style label for the zone used by the dashboard."""
    when = when or datetime.now(timezone.utc)
    off = (when.astimezone(tz) if tz else when.astimezone()).utcoffset()
    minutes = int(off.total_seconds() // 60)
    sign = "+" if minutes >= 0 else "-"
    return f"UTC{sign}{abs(minutes) // 60:02d}:{abs(minutes) % 60:02d}"


# ------------------------------------------------------------------ visits
def merge_visits(records: list[dict], max_gap: float = VISIT_GAP_SECONDS) -> list[dict]:
    """Merge consecutive records of the same session, domain and category.

    Records are ordered per session by start time. A record joins the previous
    visit when it continues it within `max_gap` seconds. Visit seconds are the
    sum of the merged records, so totals are unchanged. Records without
    timestamps cannot be ordered and each count as their own visit.
    """
    timed, untimed = [], []
    for r in records:
        try:
            timed.append((r.get("session_id") or "", parse_utc(r["started_at"]), parse_utc(r["ended_at"]), r))
        except (KeyError, TypeError, ValueError, AttributeError):
            untimed.append(r)
    timed.sort(key=lambda x: (x[0], x[1]))

    visits: list[dict] = []
    prev = None
    for sid, start, end, r in timed:
        if (prev is not None and prev["session_id"] == sid and prev["domain"] == r.get("domain")
                and prev["category"] == r["category"]
                and (start - prev["_end"]).total_seconds() <= max_gap):
            prev["seconds"] += r["seconds"]
            prev["records"] += 1
            prev["_end"] = max(prev["_end"], end)
            continue
        prev = {"session_id": sid, "domain": r.get("domain"), "category": r["category"],
                "seconds": r["seconds"], "records": 1, "_start": start, "_end": end}
        visits.append(prev)
    for r in untimed:
        visits.append({"session_id": r.get("session_id") or "", "domain": r.get("domain"),
                       "category": r["category"], "seconds": r["seconds"], "records": 1,
                       "_start": None, "_end": None})
    for v in visits:
        v["started_at"] = v.pop("_start")
        v["ended_at"] = v.pop("_end")
    return visits


def session_stats(by_category: dict[str, float], records: list[dict] | None = None) -> SessionStats:
    study = sum(by_category.get(c, 0.0) for c in STUDY)
    distraction = sum(by_category.get(c, 0.0) for c in DISTRACTION)
    neutral = sum(by_category.get(c, 0.0) for c in NEUTRAL)
    events = [v for v in merge_visits(records or []) if v["category"] in DISTRACTION]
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
