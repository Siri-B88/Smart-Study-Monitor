
import {
  useState,
  useEffect
} from "react";

import {
  Clock,
  Smartphone,
  CalendarDays,
  Volume2,
  RefreshCw,
  Trash2,
  ShieldCheck,
  Activity,
  BarChart3,
  History
} from "lucide-react";

import { apiRequest } from "../services/api";

import "./FocusHistory.css";


// ==========================================
// FORMAT DURATION
// ==========================================

function formatDuration(milliseconds = 0) {

  const seconds = Math.floor(
    milliseconds / 1000
  );

  const hours = Math.floor(
    seconds / 3600
  );

  const minutes = Math.floor(
    (seconds % 3600) / 60
  );

  const remaining = seconds % 60;

  if (hours > 0) {

    return `${hours}h ${minutes}m ${remaining}s`;

  }

  if (minutes > 0) {

    return `${minutes}m ${remaining}s`;

  }

  return `${remaining}s`;
}


// ==========================================
// FORMAT SAVED DATE
// ==========================================

function formatDate(value) {

  return new Date(value).toLocaleString(
    "en-IN",
    {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }
  );
}


// ==========================================
// CALCULATE PERCENTAGE
// ==========================================

function percentage(value, total) {

  if (!total) return 0;

  return value / total * 100;
}


// ==========================================
// MAIN COMPONENT
// ==========================================

export default function FocusHistory({
  token
}) {

  const [period, setPeriod] =
    useState("weekly");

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

  const [deleting, setDeleting] =
    useState(null);


  // ========================================
  // LOAD SAVED STATISTICS
  // ========================================

  useEffect(() => {

    let cancelled = false;

    setLoading(true);

    setStats(null);

    setError("");


    async function loadStatistics() {

      try {

        const data = await apiRequest(

          `/focus/stats?period=${period}`,

          "GET",

          null,

          token

        );

        if (!cancelled) {

          setStats(data);

          setError("");

        }

      } catch (err) {

        if (!cancelled) {

          setError(

            err.message ||
            "Unable to load focus history."

          );
        }

      } finally {

        if (!cancelled) {

          setLoading(false);

        }
      }
    }


    loadStatistics();


    return () => {

      cancelled = true;

    };

  }, [
    token,
    period,
    refreshKey
  ]);


  // ========================================
  // DELETE SESSION
  // ========================================

  async function deleteSession(sessionId) {

    if (deleting !== null) return;


    const confirmed = window.confirm(

      "Delete this saved focus session? " +
      "This action cannot be undone."

    );


    if (!confirmed) return;


    setDeleting(sessionId);

    setError("");

    setMessage("");


    try {

      await apiRequest(

        `/focus/sessions/${sessionId}`,

        "DELETE",

        null,

        token

      );


      setMessage(

        "Focus session deleted successfully."

      );


      // Reload statistics after deletion.

      setRefreshKey(
        previous => previous + 1
      );


    } catch (err) {

      setError(

        err.message ||
        "Unable to delete session."

      );

    } finally {

      setDeleting(null);

    }
  }


  // ========================================
  // CHANGE REPORT PERIOD
  // ========================================

  function changePeriod(value) {

    if (value === period) return;

    setStats(null);

    setMessage("");

    setPeriod(value);
  }


  // ========================================
  // COMPUTE AGGREGATE VALUES
  // ========================================

  const monitoringMs =
    stats?.monitoring_ms || 0;

  const phoneMs =
    stats?.phone_visible_ms || 0;

  const noPhoneMs =
    stats?.no_phone_ms || 0;

  const unknownMs =
    stats?.unknown_ms || 0;


  const phonePercentage =
    percentage(phoneMs, monitoringMs);

  const noPhonePercentage =
    percentage(noPhoneMs, monitoringMs);

  const unknownPercentage =
    percentage(unknownMs, monitoringMs);


  // ========================================
  // CHART DATA
  // ========================================

  const chartData =
    stats?.daily_data || [];

  const chartMaximum = Math.max(

    1,

    ...chartData.map(
      day => day.monitoring_ms
    )

  );


  // ========================================
  // METRIC CARDS
  // ========================================

  const metrics = [

    {

      label: "Saved sessions",

      value: stats?.total_sessions || 0,

      icon: CalendarDays,

      color: "lavender"

    },

    {

      label: "Monitoring duration",

      value: formatDuration(monitoringMs),

      icon: Clock,

      color: "mint"

    },

    {

      label: "Phone visible duration",

      value: formatDuration(phoneMs),

      icon: Smartphone,

      color: "peach"

    },

    {

      label: "Audio reminders",

      value: stats?.warning_count || 0,

      icon: Volume2,

      color: "rose"

    },

    {

      label: "No phone detected",

      value: formatDuration(noPhoneMs),

      icon: Activity,

      color: "mint"

    },

    {

      label: "Unknown duration",

      value: formatDuration(unknownMs),

      icon: Clock,

      color: "neutral"

    }

  ];


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section className="focus-history">


      {/* ==================================
          HEADER
      ================================== */}

      <header className="focus-history-heading">

        <div>

          <span className="history-eyebrow">

            PERSONAL STUDY INSIGHTS

          </span>

          <h2>My Focus History</h2>

          <p>

            Review your voluntarily saved
            monitoring sessions.

          </p>

        </div>


        <button

          type="button"

          className="history-refresh-button"

          disabled={loading || deleting !== null}

          onClick={() => {

            setMessage("");

            setRefreshKey(
              previous => previous + 1
            );

          }}

        >

          <RefreshCw size={18} />

          Refresh

        </button>

      </header>


      {/* ==================================
          PERIOD FILTERS
      ================================== */}

      <div className="history-filters">

        {[

          ["daily", "Daily"],

          ["weekly", "Weekly"],

          ["monthly", "Monthly"],

          ["all", "All time"]

        ].map(([value, label]) => (

          <button

            type="button"

            key={value}

            disabled={deleting !== null}

            className={

              period === value

                ? "history-filter-selected"

                : ""

            }

            onClick={() =>
              changePeriod(value)
            }

          >

            {label}

          </button>

        ))}

      </div>


      {/* LOADING STATE */}

      {loading && (

        <div className="history-empty">

          <RefreshCw size={28} />

          <p>Loading your focus history...</p>

        </div>

      )}


      {/* ERROR MESSAGE */}

      {error && (

        <div

          className="focus-error"

          role="alert"

        >

          {error}

        </div>

      )}


      {/* SUCCESS MESSAGE */}

      {message && (

        <div

          className="history-success"

          role="status"

        >

          {message}

        </div>

      )}


      {!loading && stats && (

        <>


          {/* ==============================
              METRIC CARDS
          ============================== */}

          <div className="history-metrics">

            {metrics.map(metric => {

              const Icon = metric.icon;

              return (

                <article

                  key={metric.label}

                  className={
                    `history-metric ${metric.color}`
                  }

                >

                  <Icon size={26} />

                  <strong>{metric.value}</strong>

                  <span>{metric.label}</span>

                </article>

              );
            })}

          </div>


          {/* ==============================
              OVERALL BREAKDOWN
          ============================== */}

          <article className="history-card">

            <h3>

              <Activity size={22} />

              Overall Session Breakdown

            </h3>


            {monitoringMs === 0 ? (

              <div className="history-empty">

                No saved monitoring sessions
                in this period.

              </div>

            ) : (

              <div className="history-breakdown">


                {/* DONUT CHART */}

                <div

                  className="history-donut"

                  role="img"

                  aria-label={
                    `Phone visible ${phonePercentage.toFixed(1)} percent, ` +
                    `no phone detected ${noPhonePercentage.toFixed(1)} percent, ` +
                    `unknown ${unknownPercentage.toFixed(1)} percent`
                  }

                  style={{

                    background: `conic-gradient(

                      #78ad92
                      0%
                      ${noPhonePercentage}%,

                      #e6b484
                      ${noPhonePercentage}%
                      ${noPhonePercentage + phonePercentage}%,

                      #b5adbf
                      ${noPhonePercentage + phonePercentage}%
                      100%

                    )`

                  }}

                >

                  <div className="history-donut-center">

                    <strong>

                      {phonePercentage.toFixed(1)}%

                    </strong>

                    <span>Phone visible</span>

                  </div>

                </div>


                {/* BREAKDOWN LEGEND */}

                <div className="history-legend">

                  {[

                    {

                      label: "No phone detected",

                      duration: noPhoneMs,

                      percent: noPhonePercentage,

                      color: "#78ad92"

                    },

                    {

                      label: "Phone visible",

                      duration: phoneMs,

                      percent: phonePercentage,

                      color: "#e6b484"

                    },

                    {

                      label: "Unknown time",

                      duration: unknownMs,

                      percent: unknownPercentage,

                      color: "#b5adbf"

                    }

                  ].map(item => (

                    <div

                      key={item.label}

                      className="history-legend-item"

                    >

                      <span

                        className="history-legend-dot"

                        style={{

                          background: item.color

                        }}

                      />


                      <div>

                        <strong>{item.label}</strong>

                        <small>

                          {formatDuration(item.duration)}

                        </small>

                      </div>


                      <b>

                        {item.percent.toFixed(1)}%

                      </b>

                    </div>

                  ))}

                </div>

              </div>

            )}

          </article>


          {/* ==============================
              DAILY MONITORING CHART
          ============================== */}

          <article className="history-card">

            <h3>

              <BarChart3 size={22} />

              Monitoring History

            </h3>

            <p className="muted">

              Saved monitoring duration by date.

            </p>


            {chartData.length === 0 ? (

              <div className="history-empty">

                Your saved sessions will appear here.

              </div>

            ) : (

              <>

                <div className="history-chart-scroll">

                  <div

                    className="history-chart"

                    style={{

                      minWidth: Math.max(

                        280,

                        chartData.length * 65

                      )

                    }}

                  >

                    {chartData.map(day => (

                      <div

                        className="history-chart-column"

                        key={day.date}

                      >

                        <span>

                          {formatDuration(
                            day.monitoring_ms
                          )}

                        </span>


                        <div className="history-bar-track">

                          <div

                            className="history-bar-stack"

                            style={{

                              height: `${

                                day.monitoring_ms /
                                chartMaximum * 100

                              }%`

                            }}

                          >


                            <div

                              style={{

                                background: "#78ad92",

                                height: `${percentage(

                                  day.no_phone_ms,

                                  day.monitoring_ms

                                )}%`

                              }}

                              title={

                                "No phone detected: " +

                                formatDuration(day.no_phone_ms)

                              }

                            />


                            <div

                              style={{

                                background: "#e6b484",

                                height: `${percentage(

                                  day.phone_visible_ms,

                                  day.monitoring_ms

                                )}%`

                              }}

                              title={

                                "Phone visible: " +

                                formatDuration(day.phone_visible_ms)

                              }

                            />


                            <div

                              style={{

                                background: "#b5adbf",

                                height: `${percentage(

                                  day.unknown_ms,

                                  day.monitoring_ms

                                )}%`

                              }}

                              title={

                                "Unknown time: " +

                                formatDuration(day.unknown_ms)

                              }

                            />

                          </div>

                        </div>


                        <small>

                          {day.date.slice(8, 10)}

                          {"/"}

                          {day.date.slice(5, 7)}

                        </small>

                      </div>

                    ))}

                  </div>

                </div>


                <div className="history-chart-legend">

                  <span>

                    <i style={{
                      background: "#78ad92"
                    }} />

                    No phone detected

                  </span>

                  <span>

                    <i style={{
                      background: "#e6b484"
                    }} />

                    Phone visible

                  </span>

                  <span>

                    <i style={{
                      background: "#b5adbf"
                    }} />

                    Unknown

                  </span>

                </div>

              </>

            )}

          </article>


          {/* ==============================
              RECENT SAVED SESSIONS
          ============================== */}

          <article className="history-card">

            <h3>

              <History size={22} />

              Recent Saved Sessions

            </h3>

            <p className="muted">

              Your latest 10 saved sessions
              in the selected period.

            </p>


            {stats.recent_sessions.length === 0 ? (

              <div className="history-empty">

                <CalendarDays size={35} />

                <p>No saved sessions yet.</p>

                <small>

                  Stop Live Monitor and choose
                  Save session to create a record.

                </small>

              </div>

            ) : (

              <div className="history-session-list">

                {stats.recent_sessions.map(session => (

                  <article

                    key={session.id}

                    className="history-session"

                  >

                    <div className="history-session-icon">

                      <CalendarDays size={25} />

                    </div>


                    <div className="history-session-details">

                      <h4>

                        {formatDate(session.created_at)}

                      </h4>

                      <div className="history-session-tags">

                        <span>

                          Monitoring:

                          {" "}

                          {formatDuration(
                            session.monitoring_ms
                          )}

                        </span>


                        <span>

                          Phone visible:

                          {" "}

                          {formatDuration(
                            session.phone_visible_ms
                          )}

                        </span>


                        <span>

                          No phone detected:

                          {" "}

                          {formatDuration(
                            session.no_phone_ms
                          )}

                        </span>


                        <span>

                          Unknown:

                          {" "}

                          {formatDuration(
                            session.unknown_ms
                          )}

                        </span>


                        <span>

                          Reminders:

                          {" "}

                          {session.warning_count}

                        </span>

                      </div>

                    </div>


                    <button

                      type="button"

                      className="history-delete-button"

                      disabled={deleting !== null}

                      aria-label="Delete saved focus session"

                      onClick={() =>
                        deleteSession(session.id)
                      }

                    >

                      <Trash2 size={19} />

                      {deleting === session.id

                        ? "Deleting..."

                        : "Delete"}

                    </button>

                  </article>

                ))}

              </div>

            )}

          </article>


          {/* ==============================
              EXPLANATION AND PRIVACY
          ============================== */}

          <div className="history-privacy">

            <ShieldCheck size={28} />

            <div>

              <h4>Your data, your choice</h4>

              <p>

                These statistics are private
                to your student account.

                You can delete saved sessions
                whenever you choose.

                Phone visibility is not proof
                of phone use or distraction.

                Unknown intervals represent
                uncertain or unavailable
                detection results.

              </p>

            </div>

          </div>

        </>

      )}

    </section>

  );
}
