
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
// DATE FILTERS
// ==========================================

const PERIODS = [
  ["daily", "Daily"],
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
  ["all", "All time"]
];


// ==========================================
// FORMAT DURATION
// ==========================================

function formatDuration(value = 0) {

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
// FORMAT WEEKDAY
// ==========================================

function formatWeekday(value) {

  return new Date(
    `${value}T12:00:00+05:30`
  ).toLocaleDateString(
    "en-IN",
    {
      weekday: "short",
      timeZone: "Asia/Kolkata"
    }
  );

}


// ==========================================
// VERTICAL STUDY PROGRESS CHART
// ==========================================

function StudyProgressChart({
  chartData,
  period,
  totalSessions
}) {

  const maxSeconds = chartData.reduce(

    (max, item) => Math.max(

      max,

      Number(item.seconds) || 0

    ),

    1

  );

  const heading = {

    daily: "Today's Study Progress",

    weekly: "Weekly Study Progress",

    monthly: "Monthly Study Progress",

    all: "All Time Study Progress"

  };


  return (

    <article className="pmh-panel">

      <h3>

        <BarChart3 size={22} />

        {heading[period] || "Study Progress"}

      </h3>

      <p className="pmh-chart-description">

        Completed Focus Timer study duration
        for the selected period.

      </p>


      {totalSessions === 0 && (

        <div className="pmh-empty">

          No completed Focus Timer sessions
          recorded for this period.

        </div>

      )}


      {chartData.length > 0 && (

        <div className="pmh-vertical-chart">

          {chartData.map(item => {

            const seconds = Math.max(

              0,

              Number(item.seconds) || 0

            );

            const height = Math.min(

              100,

              seconds / maxSeconds * 100

            );


            return (

              <div

                className="pmh-vertical-column"

                key={item.date}

              >

                {/* DURATION ABOVE BAR */}

                <span className="pmh-bar-duration">

                  {formatDuration(seconds)}

                </span>


                {/* VERTICAL BAR */}

                <div

                  className="pmh-vertical-track"

                  title={
                    `${item.label}: ${
                      formatDuration(seconds)
                    }`
                  }

                >

                  <div

                    className="pmh-vertical-fill"

                    style={{
                      height: `${height}%`
                    }}

                  />

                </div>


                {/* WEEKDAY */}

                <strong className="pmh-bar-weekday">

                  {formatWeekday(item.date)}

                </strong>


                {/* DATE */}

                <span className="pmh-bar-date">

                  {item.label}

                </span>


                {/* SESSION COUNT */}

                <small className="pmh-bar-count">

                  {item.sessions} session(s)

                </small>

              </div>

            );

          })}

        </div>

      )}

    </article>

  );

}


// ==========================================
// MAIN PARENT COMPONENT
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

    let refreshTimer = null;

    setStats(null);

    setError("");

    setLastUpdated(null);

    setLoading(true);


    async function loadStatistics() {

      if (cancelled) return;

      let continueRefresh = true;


      try {

        const data = await apiRequest(

          `/parent/students/${
            encodeURIComponent(studentId)
          }/report?period=${period}`,

          "GET",

          null,

          token

        );


        // Verify the report belongs to the
        // currently selected linked student.

        if (

          !data ||

          String(data.student_id) !==
            String(studentId) ||

          data.period !== period ||

          !Array.isArray(data.chart_data)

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

        continueRefresh = false;

        if (!cancelled) {

          setStats(null);

          setLastUpdated(null);

          setError(

            err.message ||

            "Unable to load study progress."

          );

        }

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

  }, [

    token,

    studentId,

    period,

    refreshKey

  ]);


  // ========================================
  // CHANGE REPORT PERIOD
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
  // MANUAL REFRESH
  // ========================================

  function refreshReport() {

    setLoading(true);

    setRefreshKey(value => value + 1);

  }


  // ========================================
  // VALIDATE CURRENT REPORT
  // ========================================

  const validStats =

    stats &&

    token &&

    String(stats.student_id) ===
      String(studentId) &&

    stats.period === period

      ? stats

      : null;


  // ========================================
  // SIX STUDY METRIC CARDS
  // ========================================

  const metrics = validStats ? [

    {

      label: "Completed Focus Sessions",

      value: validStats.total_sessions,

      icon: CalendarDays,

      color: "lavender"

    },

    {

      label: "Total Study Duration",

      value: formatDuration(
        validStats.total_seconds
      ),

      icon: Clock,

      color: "mint"

    },

    {

      label: "Average Session Duration",

      value: formatDuration(
        validStats.average_session_seconds
      ),

      icon: Timer,

      color: "peach"

    },

    {

      label: "Active Study Days",

      value: validStats.active_days,

      icon: CalendarDays,

      color: "rose"

    },

    {

      label: "Daily Average",

      value: formatDuration(
        validStats.average_daily_seconds
      ),

      icon: Activity,

      color: "mint"

    },

    {

      label: "Study Consistency",

      value: `${validStats.consistency}%`,

      icon: TrendingUp,

      color: "soft-purple"

    }

  ] : [];


  // ========================================
  // CHART DATA
  // ========================================

  const chartData =
    validStats?.chart_data || [];


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section className="parent-monitor-history">


      {/* ===================================
          HEADER
      =================================== */}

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

          onClick={refreshReport}

        >

          <RefreshCw size={17} />

          {loading ? "Loading..." : "Refresh"}

        </button>

      </div>


      {/* ===================================
          DATE FILTERS
      =================================== */}

      <div className="pmh-filters">

        {PERIODS.map(([value, label]) => (

          <button

            key={value}

            type="button"

            className={

              period === value

                ? "selected"

                : ""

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

          <p>{error}</p>

          <button

            type="button"

            className="pmh-refresh"

            onClick={refreshReport}

          >

            Retry

          </button>

        </div>

      )}


      {/* NO STUDENT SELECTED */}

      {!studentId && (

        <div className="pmh-empty">

          Select a linked student to view

          their shared study progress.

        </div>

      )}


      {/* ===================================
          ACTUAL STUDY REPORT
      =================================== */}

      {!loading && validStats && (

        <>

          {/* REPORT DATE RANGE */}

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

                  <strong>

                    {metric.value}

                  </strong>

                  <span>

                    {metric.label}

                  </span>

                </article>

              );

            })}

          </div>


          {/* =================================
              RESTORED VERTICAL BAR CHART
          ================================= */}

          <StudyProgressChart

            chartData={chartData}

            period={period}

            totalSessions={
              validStats.total_sessions
            }

          />


          {/* =================================
              COMPLETED FOCUS TIMER SUMMARY
          ================================= */}

          <article className="pmh-panel">

            <h3>

              <Timer size={22} />

              Focus Timer Summary

            </h3>


            <p className="pmh-chart-description">

              Shared completed study-timer
              statistics for the selected period.

            </p>


            <div className="pmh-focus-summary">

              <div className="pmh-focus-card">

                <CalendarDays size={24} />

                <span>

                  Completed Focus Sessions

                </span>

                <strong>

                  {validStats.total_sessions}

                </strong>

              </div>


              <div className="pmh-focus-card">

                <Clock size={24} />

                <span>

                  Total Focus Duration

                </span>

                <strong>

                  {formatDuration(
                    validStats.total_seconds
                  )}

                </strong>

              </div>


              <div className="pmh-focus-card">

                <Timer size={24} />

                <span>

                  Average Session Duration

                </span>

                <strong>

                  {formatDuration(
                    validStats.average_session_seconds
                  )}

                </strong>

              </div>

            </div>

          </article>


          {/* =================================
              STUDY CONSISTENCY
          ================================= */}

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

                  width: `${
                    Math.max(

                      0,

                      Math.min(
                        100,
                        validStats.consistency
                      )

                    )
                  }%`,

                  background: "#84b49b"

                }}

              />

            </div>


            <p>

              This measures recorded study activity,

              not academic performance.

            </p>

          </article>


          {/* =================================
              LEARNING SUPPORT
          ================================= */}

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


      {/* ===================================
          SHARING INFORMATION
      =================================== */}

      <div className="pmh-notice">

        <ShieldCheck size={24} />

        <p>

          This report contains authorized completed

          study-session statistics. Personal camera

          monitoring and browsing activity remain

          private to the student.

        </p>

      </div>

    </section>

  );

}
