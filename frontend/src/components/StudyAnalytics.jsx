import { useEffect, useState } from "react";
import { apiRequest } from "../services/api";
import { Clock, Calendar, BookOpen } from "lucide-react";

export default function StudyAnalytics({ stats, token }) {

  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    let active = true;

    async function loadHistory() {

      try {
        const data = await apiRequest(
          "/study/sessions",
          "GET",
          null,
          token
        );

        if (active) setHistory(data);

      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadHistory();

    return () => {
      active = false;
    };

  }, [token, stats.total_sessions]);

  const weekly = stats.weekly_data || [];

  const maxMinutes = Math.max(
    1,
    ...weekly.map(day => day.minutes)
  );

  return (
    <div className="analytics-page">

      <div className="student-stats">

        <div className="stat-tile">
          <Clock size={24} />
          <p>Today's focus</p>
          <strong>
            {Math.floor(stats.today_seconds / 60)} min
          </strong>
        </div>

        <div className="stat-tile">
          <Calendar size={24} />
          <p>Last seven days</p>
          <strong>{stats.weekly_minutes} min</strong>
        </div>

        <div className="stat-tile">
          <BookOpen size={24} />
          <p>Completed sessions</p>
          <strong>{stats.total_sessions}</strong>
        </div>

      </div>

      <section className="student-card analytics-chart-card">

        <h3>Your weekly study activity</h3>

        <p className="muted">
          Completed focus minutes over the last seven days.
        </p>

        <div className="analytics-bars">

          {weekly.map(day => (

            <div
              className="analytics-column"
              key={day.date}
            >

              <span>{day.minutes}m</span>

              <div className="analytics-bar-track">

                <div
                  className="analytics-bar-fill"
                  style={{
                    height:
                      `${day.minutes / maxMinutes * 100}%`
                  }}
                />

              </div>

              <strong>{day.day}</strong>

            </div>
          ))}

        </div>

      </section>

      <section className="student-card analytics-chart-card">

        <h3>Study session history</h3>

        {error && (
          <div className="focus-error">{error}</div>
        )}

        {loading && <p>Loading sessions...</p>}

        {!loading && !error && history.length === 0 && (
          <p className="muted">
            Your completed focus sessions will appear here.
          </p>
        )}

        {history.map(session => (

          <div className="study-history-row" key={session.id}>

            <div>
              <strong>Focus session</strong>
              <p className="muted">

                {new Date(
                  session.completed_at
                ).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata"
                })}

              </p>
            </div>

            <span>
              {Math.floor(session.duration_seconds / 60)} min
            </span>

          </div>

        ))}

      </section>

    </div>
  );
}