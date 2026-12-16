
import { useEffect, useState } from "react";

import {
  Clock,
  BookOpen,
  Gamepad2,
  Target,
  HelpCircle,
  History,
  RefreshCw,
  Trash2,
  BarChart3,
  ShieldCheck,
  CalendarDays
} from "lucide-react";

import { apiRequest } from "../services/api";

import "./WebsiteHistory.css";


// ==========================================
// CATEGORY CONFIGURATION
// ==========================================

const CATEGORIES = [
  {
    key: "educational_ms",
    label: "Educational",
    color: "#84b49b",
    background: "#e3f1e7",
    icon: BookOpen
  },
  {
    key: "entertainment_ms",
    label: "Entertainment",
    color: "#e6b484",
    background: "#fff0d9",
    icon: Gamepad2
  },
  {
    key: "focus_support_ms",
    label: "Focus Support",
    color: "#9276ce",
    background: "#eae1f8",
    icon: Target
  },
  {
    key: "uncertain_ms",
    label: "Uncertain",
    color: "#b5adbf",
    background: "#eee8f4",
    icon: HelpCircle
  }
];

const PERIODS = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "all", label: "All Time" }
];


// ==========================================
// FORMAT DURATION
// ==========================================

function formatDuration(milliseconds = 0) {

  const seconds = Math.floor(
    Math.max(0, Number(milliseconds) || 0) / 1000
  );

  const hours = Math.floor(seconds / 3600);

  const minutes = Math.floor(
    (seconds % 3600) / 60
  );

  const remainder = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${remainder}s`;
  }

  if (minutes > 0) {
    return `${minutes}m ${remainder}s`;
  }

  return `${remainder}s`;
}


// ==========================================
// FORMAT DATE AND TIME
// ==========================================

function formatDate(value) {

  return new Date(value).toLocaleString(
    "en-IN",
    {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    }
  );
}


function formatDay(value) {

  return new Date(
    `${value}T12:00:00+05:30`
  ).toLocaleDateString(
    "en-IN",
    {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short"
    }
  );
}


// ==========================================
// CALCULATE PERCENTAGE
// ==========================================

function percentage(value, total) {

  if (!total) return 0;

  return Math.max(
    0,
    Math.min(100, value / total * 100)
  );
}


// ==========================================
// METRIC CARD
// ==========================================

function MetricCard({
  title,
  value,
  icon: Icon,
  background,
  subtitle
}) {

  return (
    <div
      className="wh-metric-card"
      style={{ background }}
    >

      <div className="wh-metric-icon">
        <Icon size={23} />
      </div>

      <div className="wh-metric-label">
        {title}
      </div>

      <div className="wh-metric-value">
        {value}
      </div>

      {subtitle && (
        <div className="wh-metric-subtitle">
          {subtitle}
        </div>
      )}

    </div>
  );
}


// ==========================================
// CATEGORY DISTRIBUTION DONUT
// ==========================================

function CategoryDistribution({ stats }) {

  const total = stats.total_ms || 0;

  let offset = 0;

  const segments = CATEGORIES.map(item => {

    const start = offset;

    offset += percentage(
      stats[item.key] || 0,
      total
    );

    return `${item.color} ${start}% ${offset}%`;
  });

  const gradient = total > 0

    ? `conic-gradient(${segments.join(", ")})`

    : "#eee8f4";

  return (

    <section className="wh-card">

      <div className="wh-card-heading">

        <BarChart3 size={22} />

        <div>
          <h3>Category Distribution</h3>
          <p>Breakdown of saved session time</p>
        </div>

      </div>

      <div className="wh-distribution">

        <div
          className="wh-donut"
          style={{ background: gradient }}
        >

          <div className="wh-donut-center">

            <strong>
              {formatDuration(total)}
            </strong>

            <span>Total time</span>

          </div>

        </div>

        <div className="wh-legend">

          {CATEGORIES.map(item => (

            <div
              className="wh-legend-item"
              key={item.key}
            >

              <span
                className="wh-color-dot"
                style={{
                  background: item.color
                }}
              />

              <div className="wh-legend-name">

                <strong>{item.label}</strong>

                <small>
                  {percentage(
                    stats[item.key] || 0,
                    total
                  ).toFixed(1)}%
                </small>

              </div>

              <strong>
                {formatDuration(
                  stats[item.key]
                )}
              </strong>

            </div>

          ))}

        </div>

      </div>

    </section>

  );
}


// ==========================================
// DAILY ACTIVITY CHART
// ==========================================

function DailyActivity({ data = [] }) {

  const maxDuration = Math.max(
    1,
    ...data.map(day => day.total_ms || 0)
  );

  return (

    <section className="wh-card">

      <div className="wh-card-heading">

        <CalendarDays size={22} />

        <div>
          <h3>Daily Website Activity</h3>
          <p>Saved personal sessions by date</p>
        </div>

      </div>

      {!data.length ? (

        <div className="wh-empty">
          No activity saved for this period.
        </div>

      ) : (

        <div className="wh-daily-chart">

          {data.map(day => (

            <div
              className="wh-day"
              key={day.date}
            >

              <div className="wh-day-heading">

                <strong>
                  {formatDay(day.date)}
                </strong>

                <span>
                  {formatDuration(day.total_ms)}
                  {" · "}
                  {day.sessions} session(s)
                </span>

              </div>

              <div className="wh-stacked-track">

                {CATEGORIES.map(item => (

                  <div
                    key={item.key}
                    className="wh-stacked-segment"
                    title={
                      `${item.label}: ${
                        formatDuration(
                          day[item.key]
                        )
                      }`
                    }
                    style={{
                      width: `${
                        percentage(
                          day[item.key] || 0,
                          maxDuration
                        )
                      }%`,
                      background: item.color
                    }}
                  />

                ))}

              </div>

            </div>

          ))}

        </div>

      )}

      <div className="wh-chart-key">

        {CATEGORIES.map(item => (

          <span key={item.key}>

            <i
              style={{
                background: item.color
              }}
            />

            {item.label}

          </span>

        ))}

      </div>

    </section>

  );
}


// ==========================================
// SAVED SESSION HISTORY
// ==========================================

function SessionHistory({
  sessions = [],
  onDelete,
  deletingId
}) {

  return (

    <section className="wh-card">

      <div className="wh-card-heading">

        <History size={23} />

        <div>
          <h3>Saved Session History</h3>
          <p>Your 10 most recent saved sessions</p>
        </div>

      </div>

      {!sessions.length ? (

        <div className="wh-empty">

          <History size={35} />

          <h4>No saved sessions yet</h4>

          <p>
            Complete a personal session using
            the Focus extension to see it here.
          </p>

        </div>

      ) : (

        <div className="wh-session-list">

          {sessions.map(session => (

            <article
              className="wh-session"
              key={session.id}
            >

              <div className="wh-session-top">

                <div className="wh-session-icon">
                  <Clock size={23} />
                </div>

                <div className="wh-session-info">

                  <h4>
                    Session #{session.id}
                  </h4>

                  <p>
                    {formatDate(
                      session.created_at
                    )}
                  </p>

                </div>

                <div className="wh-session-total">

                  <strong>
                    {formatDuration(
                      session.total_ms
                    )}
                  </strong>

                  <small>Total duration</small>

                </div>

                <button
                  type="button"
                  className="wh-delete-button"
                  disabled={deletingId !== null}
                  title="Delete saved session"
                  aria-label={
                    `Delete session ${session.id}`
                  }
                  onClick={() =>
                    onDelete(session.id)
                  }
                >

                  {deletingId === session.id

                    ? "..."

                    : <Trash2 size={18} />

                  }

                </button>

              </div>

              <div className="wh-session-categories">

                {CATEGORIES.map(item => (

                  <div
                    className="wh-session-category"
                    key={item.key}
                    style={{
                      background: item.background
                    }}
                  >

                    <span>{item.label}</span>

                    <strong>
                      {formatDuration(
                        session[item.key]
                      )}
                    </strong>

                  </div>

                ))}

              </div>

              <div className="wh-stacked-track">

                {CATEGORIES.map(item => (

                  <div
                    key={item.key}
                    style={{
                      width: `${
                        percentage(
                          session[item.key] || 0,
                          session.total_ms
                        )
                      }%`,
                      background: item.color
                    }}
                  />

                ))}

              </div>

            </article>

          ))}

        </div>

      )}

    </section>

  );
}


// ==========================================
// MAIN WEBSITE HISTORY COMPONENT
// ==========================================

export default function WebsiteHistory({ token }) {

  const [period, setPeriod] =
    useState("all");

  const [stats, setStats] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  const [deletingId, setDeletingId] =
    useState(null);

  const [lastUpdated, setLastUpdated] =
    useState(null);


  // ========================================
  // FETCH ACTUAL POSTGRESQL ANALYTICS
  // ========================================

  useEffect(() => {

    if (!token) {

      setStats(null);
      setLastUpdated(null);
      setLoading(false);
      setError("Please sign in again.");

      return;
    }

    let cancelled = false;
    let fetching = false;
    let timer = null;

    setStats(null);
    setLastUpdated(null);
    setLoading(true);
    setError("");

    async function loadStatistics() {

      if (cancelled || fetching) return;

      fetching = true;

      try {

        const result = await apiRequest(
          `/website/stats?period=${period}`,
          "GET",
          null,
          token
        );

        if (cancelled) return;

        if (
          !result ||
          !Array.isArray(result.daily_data) ||
          !Array.isArray(result.recent_sessions) ||
          result.period !== period
        ) {

          throw new Error(
            "Unexpected analytics response."
          );
        }

        setStats(result);
        setError("");
        setLastUpdated(new Date());

      } catch (err) {

        if (cancelled) return;

        setStats(null);

        setLastUpdated(null);

        setError(
          err.message ||
          "Unable to retrieve website history."
        );

        clearInterval(timer);

      } finally {

        fetching = false;

        if (!cancelled) {

          setLoading(false);

        }

      }

    }

    // Initial fetch
    loadStatistics();

    // Refresh saved summaries every 30 seconds
    timer = setInterval(() => {

      if (!document.hidden) {

        loadStatistics();

      }

    }, 30000);

    // Cleanup when the component is closed
    return () => {

      cancelled = true;

      clearInterval(timer);

    };

  }, [token, period, refreshKey]);


  // ========================================
  // DELETE PERSONAL SESSION
  // ========================================

  async function deleteSession(sessionId) {

    if (!token || deletingId !== null) {

      return;

    }

    const approved = window.confirm(

      "Delete this saved personal session? " +
      "This action cannot be undone."

    );

    if (!approved) return;

    setDeletingId(sessionId);
    setMessage("");

    try {

      await apiRequest(
        `/website/sessions/${sessionId}`,
        "DELETE",
        null,
        token
      );

      setMessage("Session deleted successfully.");

      setRefreshKey(previous => previous + 1);

    } catch (err) {

      setMessage(
        err.message || "Unable to delete session."
      );

    } finally {

      setDeletingId(null);

    }

  }


  // ========================================
  // DASHBOARD INTERFACE
  // ========================================

  return (

    <div className="wh-container">

      {/* HEADER */}

      <div className="wh-header">

        <div className="wh-header-left">

          <div className="wh-header-icon">
            <BarChart3 size={30} />
          </div>

          <div>

            <h2>Website Activity Insights</h2>

            <p>
              Your saved personal study sessions
            </p>

          </div>

        </div>

        <button
          type="button"
          className="wh-refresh-button"
          title="Refresh analytics"
          aria-label="Refresh analytics"
          onClick={() =>
            setRefreshKey(previous => previous + 1)
          }
        >

          <RefreshCw
            size={19}
            className={
              loading ? "wh-spinning" : ""
            }
          />

          Refresh

        </button>

      </div>


      {/* PERIOD FILTER */}

      <div className="wh-toolbar">

        <div className="wh-period-selector">

          {PERIODS.map(item => (

            <button
              type="button"
              key={item.value}
              className={
                period === item.value
                  ? "wh-period-button active"
                  : "wh-period-button"
              }
              onClick={() =>
                setPeriod(item.value)
              }
            >

              {item.label}

            </button>

          ))}

        </div>

        <span className="wh-update-status">

          {lastUpdated

            ? `Updated at ${
                lastUpdated.toLocaleTimeString(
                  "en-IN",
                  {
                    timeZone: "Asia/Kolkata",
                    hour: "numeric",
                    minute: "2-digit"
                  }
                )
              }`

            : "Personal session analytics"

          }

        </span>

      </div>


      {/* STATUS MESSAGES */}

      {message && (

        <div
          className="wh-message"
          role="status"
        >
          {message}
        </div>

      )}

      {error && (

        <div
          className="wh-error"
          role="alert"
        >

          <p>{error}</p>

          <button
            type="button"
            onClick={() =>
              setRefreshKey(previous => previous + 1)
            }
          >
            Retry
          </button>

        </div>

      )}

      {loading && (

        <div className="wh-loading">

          <RefreshCw
            size={25}
            className="wh-spinning"
          />

          Loading saved website activity...

        </div>

      )}


      {/* ACTUAL ANALYTICS */}

      {!loading && !error && stats && (

        <>

          <div className="wh-metrics-grid">

            <MetricCard

              title="Total Session Time"

              value={formatDuration(
                stats.total_ms
              )}

              icon={Clock}

              background="#eae1f8"

              subtitle="Saved personal duration"

            />

            <MetricCard

              title="Saved Sessions"

              value={stats.total_sessions || 0}

              icon={History}

              background="#ffffff"

              subtitle="Completed and saved"

            />

            {CATEGORIES.map(item => (

              <MetricCard

                key={item.key}

                title={item.label}

                value={formatDuration(
                  stats[item.key]
                )}

                icon={item.icon}

                background={item.background}

                subtitle={
                  `${percentage(
                    stats[item.key] || 0,
                    stats.total_ms
                  ).toFixed(1)}% of saved time`
                }

              />

            ))}

          </div>


          {/* CHARTS */}

          <div className="wh-charts-grid">

            <CategoryDistribution
              stats={stats}
            />

            <DailyActivity
              data={stats.daily_data}
            />

          </div>


          {/* SESSION HISTORY */}

          <SessionHistory

            sessions={stats.recent_sessions}

            onDelete={deleteSession}

            deletingId={deletingId}

          />


          {/* PRIVACY INFORMATION */}

          <div className="wh-privacy">

            <ShieldCheck size={27} />

            <div>

              <strong>
                Your personal session history
              </strong>

              <p>
                Only saved category duration
                summaries appear here. These
                predictions describe selected
                resources, not your attention
                or productivity. You can delete
                your saved sessions at any time.
              </p>

            </div>

          </div>

        </>

      )}

    </div>

  );

}
