"""Smart Study Monitor – study dashboard (Streamlit).

Run from the repository root:

    streamlit run website-tracking/dashboard/study_dashboard.py

Reads the same SQLite activity store the API writes to (SSM_ACTIVITY_DB,
default website-tracking/data/activity.db). It works even when the API is not
running. The YOLO phone monitor (app.py) is a separate program and is not
affected by this dashboard.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import altair as alt
import pandas as pd
import streamlit as st

DASH_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(DASH_DIR))
sys.path.insert(0, str(DASH_DIR.parent / "api"))

from activity_store import ActivityStore  # noqa: E402
from analytics import (  # noqa: E402
    CATEGORY_LABELS, category_rows, format_duration, format_local, session_stats, utc_offset_label,
)

DEFAULT_DB = DASH_DIR.parent / "data" / "activity.db"

# Validated categorical slots (light / dark). Colour follows the category.
PALETTE = {
    "light": {"educational": "#257de0", "focus_support": "#00b894", "entertainment": "#f47230",
              "uncertain": "#8c8c8c", "unclassified": "#b5b5b5"},
    "dark": {"educational": "#338ced", "focus_support": "#00a888", "entertainment": "#e76624",
             "uncertain": "#8a8a8a", "unclassified": "#6b6b6b"},
}

st.set_page_config(page_title="Study Dashboard", layout="wide")


@st.cache_resource
def get_store(path: str) -> ActivityStore:
    return ActivityStore(path)


def theme_mode() -> str:
    try:
        return "dark" if st.context.theme.type == "dark" else "light"
    except AttributeError:
        return "light"


def category_chart(rows: list[dict]) -> alt.Chart:
    colors = PALETTE[theme_mode()]
    df = pd.DataFrame(rows)
    df["minutes"] = (df["seconds"] / 60).round(1)
    df["duration"] = df["seconds"].map(format_duration)
    order = df["label"].tolist()
    base = alt.Chart(df).encode(
        y=alt.Y("label:N", sort=order, title=None, axis=alt.Axis(labelLimit=200, ticks=False, domain=False)),
        x=alt.X("minutes:Q", title="Minutes", axis=alt.Axis(grid=True, gridOpacity=0.35, tickCount=5)),
        tooltip=[alt.Tooltip("label:N", title="Category"), alt.Tooltip("duration:N", title="Time")],
    )
    bars = base.mark_bar(cornerRadiusEnd=4, height=18).encode(
        color=alt.Color("category:N", scale=alt.Scale(domain=list(colors), range=list(colors.values())),
                        legend=None),
    )
    # Direct labels: identity is never colour-alone, and they relieve low-contrast hues.
    text_ink = "#efefef" if theme_mode() == "dark" else "#191919"
    labels = base.mark_text(align="left", dx=6, fontSize=12, color=text_ink).encode(text="duration:N")
    return (bars + labels).properties(height=40 * len(df) + 20)


def main() -> None:
    db_path = os.environ.get("SSM_ACTIVITY_DB", str(DEFAULT_DB))
    st.title("Study dashboard")
    st.caption("Website time recorded by the browser extension during study sessions. "
               "Domain-level only — no page titles, URLs or contents are stored.")

    if not Path(db_path).exists():
        st.info("No activity recorded yet. Start the API, then start a session from the extension.")
        return
    store = get_store(db_path)
    sessions = store.sessions()
    if not sessions:
        st.info("No sessions recorded yet.")
        return

    # Stored times are UTC; show them in this machine's local time zone.
    labels = {s["session_id"]: f"{format_local(s['started_at'])}  ·  "
                               f"{format_duration(s['seconds'])}" for s in sessions}
    choice = st.selectbox("Session", ["All sessions", *labels], format_func=lambda k: labels.get(k, k),
                          help=f"Session start times are shown in local time ({utc_offset_label()}).")
    session_id = None if choice == "All sessions" else choice

    summary = store.summary(session_id)
    chosen = [session_id] if session_id else [s["session_id"] for s in sessions]
    # session_id is attached so visits are never merged across sessions.
    records = [{**r, "session_id": sid} for sid in chosen for r in store.records(sid)]
    stats = session_stats(summary["by_category"], records)

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Study time", format_duration(stats.study_seconds), help="Educational + focus support")
    c2.metric("Distraction time", format_duration(stats.distraction_seconds), help="Entertainment")
    c3.metric("Focus ratio", "—" if stats.focus_ratio is None else f"{stats.focus_ratio:.0%}",
              help="Study ÷ (study + distraction). Uncertain time is excluded.")
    c4.metric("Distraction visits", stats.distraction_events,
              help=f"Entertainment visits (back-to-back records of one site count once). "
                   f"Longest: {format_duration(stats.longest_distraction_seconds)}")

    rows = category_rows(summary["by_category"])
    st.subheader("Time by category")
    if rows:
        st.altair_chart(category_chart(rows), width="stretch")
    with st.expander("Table view"):
        st.dataframe(pd.DataFrame([{"Category": r["label"], "Time": format_duration(r["seconds"]),
                                    "Seconds": r["seconds"]} for r in rows]),
                     hide_index=True, width="stretch")

    st.subheader("Top sites")
    domains = pd.DataFrame(summary["by_domain"])
    if not domains.empty:
        domains["Time"] = domains["seconds"].map(format_duration)
        domains["category"] = domains["category"].map(lambda c: CATEGORY_LABELS.get(c, c))
        st.dataframe(domains.rename(columns={"domain": "Domain", "category": "Category"})[
            ["Domain", "Category", "Time"]].head(25), hide_index=True, width="stretch")

    st.divider()
    st.caption("Model categories are predictions from a small dataset and can be wrong. "
               "Use per-domain overrides in the extension settings to correct a site.")
    if session_id and st.button("Delete this session's data", type="secondary"):
        deleted = store.delete_session(session_id)
        st.success(f"Deleted {deleted} records.")
        st.rerun()


main()
