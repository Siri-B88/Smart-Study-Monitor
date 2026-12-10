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


# ---------------------------------------------------------------- visit merging
from datetime import date, datetime, timedelta, timezone  # noqa: E402

from analytics import (  # noqa: E402
    format_local, local_date, merge_visits, to_local, utc_offset_label,
)

T0 = datetime(2026, 12, 9, 16, 0, 0, tzinfo=timezone.utc)


def _r(domain, category, start_s, seconds, session="s1"):
    start = T0 + timedelta(seconds=start_s)
    end = start + timedelta(seconds=seconds)
    iso = lambda d: d.strftime("%Y-%m-%dT%H:%M:%S.") + f"{d.microsecond // 1000:03d}Z"
    return {"session_id": session, "domain": domain, "category": category, "seconds": seconds,
            "started_at": iso(start), "ended_at": iso(end)}


def _by_cat(recs):
    out = {}
    for r in recs:
        out[r["category"]] = out.get(r["category"], 0) + r["seconds"]
    return out


def test_three_minute_visit_split_by_heartbeat_is_one_visit():
    recs = [_r("youtube.com", "entertainment", 0, 60), _r("youtube.com", "entertainment", 60, 60),
            _r("youtube.com", "entertainment", 120, 60)]
    s = session_stats(_by_cat(recs), list(reversed(recs)))      # order must not matter
    assert s.distraction_events == 1
    assert s.longest_distraction_seconds == 180
    assert s.distraction_seconds == 180, "totals unchanged"


def test_separate_visits_are_counted_separately():
    recs = [_r("youtube.com", "entertainment", 0, 60), _r("docs.python.org", "educational", 60, 30),
            _r("youtube.com", "entertainment", 90, 45), _r("instagram.com", "entertainment", 135, 20)]
    s = session_stats(_by_cat(recs), recs)
    assert s.distraction_events == 3 and s.longest_distraction_seconds == 60
    assert s.distraction_seconds == 125 and s.study_seconds == 30


def test_gap_threshold_is_two_seconds():
    within = [_r("youtube.com", "entertainment", 0, 60), _r("youtube.com", "entertainment", 62, 60)]
    beyond = [_r("youtube.com", "entertainment", 0, 60), _r("youtube.com", "entertainment", 62.5, 60)]
    assert session_stats(_by_cat(within), within).distraction_events == 1
    s = session_stats(_by_cat(beyond), beyond)
    assert s.distraction_events == 2 and s.longest_distraction_seconds == 60


def test_no_merge_across_sessions_or_categories():
    recs = [_r("youtube.com", "entertainment", 0, 60), _r("youtube.com", "entertainment", 60, 60, session="s2"),
            _r("youtube.com", "unclassified", 120, 5), _r("youtube.com", "entertainment", 125, 60)]
    visits = merge_visits(recs)
    assert [(v["session_id"], v["category"], v["seconds"]) for v in visits] == [
        ("s1", "entertainment", 60), ("s1", "unclassified", 5), ("s1", "entertainment", 60),
        ("s2", "entertainment", 60)]
    assert sum(v["seconds"] for v in visits) == sum(r["seconds"] for r in recs)


def test_merge_visits_keeps_records_without_timestamps():
    visits = merge_visits([{"category": "entertainment", "seconds": 5}])
    assert len(visits) == 1 and visits[0]["records"] == 1


# ---------------------------------------------------------------- time zones
IST = timezone(timedelta(hours=5, minutes=30))


def test_ist_day_boundary():
    assert local_date("2026-12-09T18:29:59.999Z", IST) == date(2026, 12, 9)
    assert local_date("2026-12-09T18:30:00.000Z", IST) == date(2026, 12, 10)
    assert local_date("2026-12-09T23:00:00Z", IST) == date(2026, 12, 10)       # UTC says the 9th
    assert format_local("2026-12-09T20:00:00.000Z", IST) == "2026-12-10 01:30"
    assert utc_offset_label(IST) == "UTC+05:30"


def test_other_offsets_and_naive_values():
    west = timezone(timedelta(hours=-5))
    assert local_date("2026-12-10T04:59:59Z", west) == date(2026, 12, 9)
    assert to_local("2026-12-09T20:00:00", IST).hour == 1, "naive stored values are UTC"
    assert to_local("2026-12-10T01:30:00+05:30", timezone.utc).hour == 20
    assert utc_offset_label(west) == "UTC-05:00"


def test_default_is_machine_local_zone():
    ts = "2026-12-09T20:00:00.000Z"
    expected = datetime(2026, 12, 9, 20, tzinfo=timezone.utc).astimezone()
    assert to_local(ts) == expected and to_local(ts).utcoffset() == expected.utcoffset()
    assert format_local(ts) == expected.strftime("%Y-%m-%d %H:%M")


def test_dashboard_counts_visits_and_shows_local_times(tmp_path, monkeypatch):
    from streamlit.testing.v1 import AppTest
    db = tmp_path / "v.db"
    store = ActivityStore(db)
    recs = [_r("docs.python.org", "educational", -420, 420)] + [
        _r("youtube.com", "entertainment", 60 * i, 60) for i in range(3)]
    store.add([{k: v for k, v in r.items()} for r in recs])
    store.close()
    monkeypatch.setenv("SSM_ACTIVITY_DB", str(db))
    at = AppTest.from_file(str(DASH / "study_dashboard.py"), default_timeout=60).run()
    assert not at.exception, at.exception
    metrics = {m.label: m for m in at.metric}
    assert metrics["Distraction time"].value == "3m 00s"
    assert metrics["Distraction visits"].value == "1"
    assert "Longest: 3m 00s" in metrics["Distraction visits"].help
    started = recs[0]["started_at"]
    assert any(o.startswith(format_local(started)) for o in at.selectbox[0].options), at.selectbox[0].options
