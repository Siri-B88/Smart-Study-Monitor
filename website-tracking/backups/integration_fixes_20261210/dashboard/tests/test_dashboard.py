"""Phase 8 tests: analytics and dashboard rendering."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

DASH = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(DASH))
sys.path.insert(0, str(DASH.parent / "api"))

from activity_store import ActivityStore  # noqa: E402
from analytics import category_rows, format_duration, session_stats  # noqa: E402


def test_session_stats():
    by_cat = {"educational": 600, "focus_support": 300, "entertainment": 100, "uncertain": 50}
    recs = [{"category": "entertainment", "seconds": 60}, {"category": "entertainment", "seconds": 40},
            {"category": "educational", "seconds": 600}]
    s = session_stats(by_cat, recs)
    assert s.study_seconds == 900 and s.distraction_seconds == 100 and s.neutral_seconds == 50
    assert s.total_seconds == 1050 and s.focus_ratio == 0.9
    assert s.distraction_events == 2 and s.longest_distraction_seconds == 60


def test_session_stats_empty():
    s = session_stats({})
    assert s.focus_ratio is None and s.total_seconds == 0 and s.distraction_events == 0


def test_category_rows_fixed_order_and_skip_zero():
    rows = category_rows({"entertainment": 10, "educational": 5, "uncertain": 0})
    assert [r["category"] for r in rows] == ["educational", "entertainment"]


@pytest.mark.parametrize("secs, text", [(0, "0s"), (59.6, "1m 00s"), (75, "1m 15s"), (3725, "1h 02m")])
def test_format_duration(secs, text):
    assert format_duration(secs) == text


def _seed(path):
    store = ActivityStore(path)
    store.add([
        {"session_id": "s1", "domain": "docs.python.org", "category": "educational", "seconds": 600,
         "started_at": "2026-11-29T10:00:00Z", "ended_at": "2026-11-29T10:10:00Z"},
        {"session_id": "s1", "domain": "youtube.com", "category": "entertainment", "seconds": 120,
         "started_at": "2026-11-29T10:10:00Z", "ended_at": "2026-11-29T10:12:00Z"},
    ])
    store.close()


def test_dashboard_renders(tmp_path, monkeypatch):
    from streamlit.testing.v1 import AppTest
    db = tmp_path / "a.db"
    _seed(db)
    monkeypatch.setenv("SSM_ACTIVITY_DB", str(db))
    at = AppTest.from_file(str(DASH / "study_dashboard.py"), default_timeout=60).run()
    assert not at.exception, at.exception
    metrics = {m.label: m.value for m in at.metric}
    assert metrics["Study time"] == "10m 00s"
    assert metrics["Distraction time"] == "2m 00s"
    assert metrics["Focus ratio"] == "83%"
    assert metrics["Distraction visits"] == "1"


def test_dashboard_without_data(tmp_path, monkeypatch):
    from streamlit.testing.v1 import AppTest
    monkeypatch.setenv("SSM_ACTIVITY_DB", str(tmp_path / "missing.db"))
    at = AppTest.from_file(str(DASH / "study_dashboard.py"), default_timeout=60).run()
    assert not at.exception
    assert any("No activity" in i.value for i in at.info)
    assert not (tmp_path / "missing.db").exists(), "dashboard must not create the DB"
