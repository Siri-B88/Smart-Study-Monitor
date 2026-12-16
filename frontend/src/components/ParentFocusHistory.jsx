
import { useState, useEffect } from "react";

import {
  Clock,
  Timer,
  CalendarDays,
  Activity,
  TrendingUp,
  RefreshCw,
  History,
  ShieldCheck,
  BarChart3
} from "lucide-react";

import { apiRequest } from "../services/api";

import "./ParentFocusHistory.css";


// ==========================================
// FORMAT DURATION
// ==========================================

function formatDuration(value) {

  const seconds = Math.max(
    0,
    Math.floor(Number(value) || 0)
  );

  const hours = Math.floor(seconds / 3600);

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
// MAIN COMPONENT
// ==========================================

export default function ParentFocusHistory({

  token,

  studentId

}) {

  const [period, setPeriod] =
    useState("weekly");

  const [stats, setStats] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  const [lastUpdated, setLastUpdated] =
    useState(null);


  // ========================================
  // FETCH AUTHORIZED STUDY STATISTICS
  // ========================================

  useEffect(() => {

    let cancelled = false;

    let refreshTimer;

    setStats(null);

    setError("");

    setLastUpdated(null);

    setLoading(true);


    async function loadStatistics() {

      if (cancelled) return;

      let continueRefresh = true;

      try {

        const data = await apiRequest(

          `/parent/students/${encodeURIComponent(studentId)}/report?period=${period}`,

          "GET",

          null,

          token

        );


        // Validate the selected student and period.

        if (

          !data ||

          String(data.student_id) !== String(studentId) ||

          data.period !== period

        ) {

          throw new Error(
            "Invalid study report response."
          );

        }


        if (!cancelled) {

          setStats(data);

          setError("");

          setLastUpdated(new Date());

        }

      } catch (err) {

        if (!cancelled) {

          setStats(null);

          setLastUpdated(null);

          setError(

            err.message ||

            "Unable to load study progress."

          );

        }

        // Do not continue polling after an error.
        // The parent can explicitly retry.

        continueRefresh = false;

      } finally {

        if (!cancelled) {

          setLoading(false);

          if (continueRefresh) {

            refreshTimer = setTimeout(

              loadStatistics,

              30000

            );

          }

        }

      }

    }


    if (token && studentId) {

      loadStatistics();

    } else {

      setLoading(false);

    }


    return () => {

      cancelled = true;

      clearTimeout(refreshTimer);

    };

  }, [token, studentId, period, refreshKey]);


  // ========================================
  // FILTER CHANGE
  // ========================================

  function changePeriod(nextPeriod) {

    if (nextPeriod === period) return;

    setStats(null);

    setLastUpdated(null);

    setError("");

    setLoading(true);

    setPeriod(nextPeriod);

  }


  // ========================================
  // VALIDATE DISPLAYED REPORT
  // ========================================

  const validStats =

    stats &&

    token &&

    String(stats.student_id) === String(studentId) &&

    stats.period === period

      ? stats

      : null;


  // ========================================
  // SIX REAL STUDY METRIC CARDS
  // ========================================

  const metrics = validStats ? [

    {

      label: "Completed sessions",

      value: validStats.total_sessions,

      icon: CalendarDays,

      color: "lavender"

    },

    {

      label: "Total study duration",

      value: formatDuration(
        validStats.total_seconds
      ),

      icon: Clock,

      color: "mint"

    },

    {

      label: "Average session duration",

      value: formatDuration(
        validStats.average_session_seconds
      ),

      icon: Timer,

      color: "peach"

    },

    {

      label: "Active study days",

      value: validStats.active_days,

      icon: CalendarDays,

      color: "rose"

    },

    {

      label: "Daily average",

      value: formatDuration(
        validStats.average_daily_seconds
      ),

      icon: Activity,

      color: "mint"

    },

    {

      label: "Study consistency",

      value: `${validStats.consistency}%`,

      icon: TrendingUp,

      color: "soft-purple"

    }

  ] : [];


  // ========================================
  // DAILY ACTIVITY CHART
  // ========================================

  const chartData =
    validStats?.chart_data || [];

  const maxSeconds = chartData.reduce(

    (max, item) => Math.max(

      max,

      Number(item.seconds) || 0

    ),

    1

  );


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section className="parent-monitor-history">


      {/* HEADER */}

      <div className="pmh-heading">

        <div className="pmh-heading-icon">

          <History size={28} />

        </div>

        <div>

          <span className="pmh-eyebrow">

            SHARED LEARNING INSIGHTS

          </span>

          <h2>Student Study Progress</h2>

          <p>

            Completed Focus Timer study sessions.

          </p>

        </div>


        <button

          type="button"

          className="pmh-refresh"

          disabled={loading || !studentId}

          onClick={() => {

            setLoading(true);

            setRefreshKey(value => value + 1);

          }}

        >

          <RefreshCw size={17} />

          Refresh

        </button>

      </div>


      {/* DATE FILTERS */}

      <div className="pmh-filters">

        {[

          ["daily", "Daily"],

          ["weekly", "Weekly"],

          ["monthly", "Monthly"],

          ["all", "All time"]

        ].map(([value, label]) => (

          <button

            key={value}

            type="button"

            className={

              period === value ? "selected" : ""

            }

            aria-pressed={period === value}

            onClick={() => changePeriod(value)}

          >

            {label}

          </button>

        ))}

      </div>


      {/* LAST UPDATED */}

      {lastUpdated && validStats && (

        <div className="pmh-updated">

          <RefreshCw size={14} />

          Last updated:{" "}

          {lastUpdated.toLocaleTimeString(

            "en-IN",

            {

              timeZone: "Asia/Kolkata"

            }

          )}

        </div>

      )}


      {/* LOADING */}

      {loading && (

        <div className="pmh-empty">

          Loading study progress...

        </div>

      )}


      {/* ERROR */}

      {error && (

        <div className="pmh-error" role="alert">

          {error}

        </div>

      )}


      {/* NO STUDENT SELECTED */}

      {!studentId && (

        <div className="pmh-empty">

          Select a linked student to view

          their shared study progress.

        </div>

      )}


      {/* REAL STUDY STATISTICS */}

      {!loading && validStats && (

        <>

          <div className="pmh-report-range">

            Report period:{" "}

            {validStats.start_date}

            {" — "}

            {validStats.end_date}

          </div>


          {/* SIX METRIC CARDS */}

          <div className="pmh-metrics">

            {metrics.map(metric => {

              const Icon = metric.icon;

              return (

                <article

                  key={metric.label}

                  className={

                    `pmh-metric ${metric.color}`

                  }

                >

                  <Icon size={27} />

                  <strong>{metric.value}</strong>

                  <span>{metric.label}</span>

                </article>

              );

            })}

          </div>


          {/* DAILY ACTIVITY CHART */}

          <article className="pmh-panel">

            <h3>

              <BarChart3 size={22} />

              Daily Study Activity

            </h3>


            {validStats.total_sessions === 0 ? (

              <div className="pmh-empty">

                No completed sessions recorded

                for this period.

              </div>

            ) : (

              <div className="pmh-activity-chart">

                {chartData.map(item => (

                  <div

                    className="pmh-chart-row"

                    key={item.date}

                  >

                    <span className="pmh-chart-date">

                      {item.label}

                    </span>


                    <div className="pmh-chart-track">

                      <div

                        className="pmh-chart-bar"

                        style={{

                          width: `${Math.max(
                            0,
                            Math.min(
                              100,
                              Number(item.seconds) /
                              maxSeconds * 100
                            )
                          )}%`

                        }}

                      />

                    </div>


                    <div className="pmh-chart-value">

                      <strong>

                        {formatDuration(item.seconds)}

                      </strong>

                      <small>

                        {item.sessions} session(s)

                      </small>

                    </div>

                  </div>

                ))}

              </div>

            )}

          </article>


          {/* CONSISTENCY */}

          <article className="pmh-panel">

            <h3>

              <TrendingUp size={22} />

              Study Consistency

            </h3>


            <div className="pmh-percentage">

              <strong>

                {validStats.consistency}%

              </strong>

              <span>

                {validStats.active_days} active days

                out of {validStats.total_days} days

              </span>

            </div>


            <div className="pmh-progress-track">

              <div

                style={{

                  width:

                    `${Math.max(
                      0,
                      Math.min(
                        100,
                        validStats.consistency
                      )
                    )}%`,

                  background: "#84b49b"

                }}

              />

            </div>

            <p>

              This measures recorded study activity,

              not academic performance.

            </p>

          </article>


          {/* RECOMMENDATION */}

          <article className="pmh-panel">

            <h3>

              <Activity size={22} />

              Learning Support

            </h3>

            <p>

              {validStats.recommendation}

            </p>

          </article>


          {/* AUTOMATIC REFRESH */}

          <div className="pmh-sync">

            <RefreshCw size={19} />

            Automatically refreshed every 30 seconds.

          </div>

        </>

      )}


      {/* SHARING INFORMATION */}

      <div className="pmh-notice">

        <ShieldCheck size={24} />

        <p>

          This report contains authorized completed

          study-session statistics. Personal camera

          monitoring records remain private.

        </p>

      </div>

    </section>

  );

}
