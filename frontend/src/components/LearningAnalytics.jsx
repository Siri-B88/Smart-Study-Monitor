
import { useEffect, useState } from "react";

import {
  Brain,
  Layers,
  Target,
  ListChecks,
  TrendingUp,
  Lightbulb,
  BookOpen,
  History,
  RefreshCw
} from "lucide-react";

import { apiRequest } from "../services/api";

import "./LearningAnalytics.css";

export default function LearningAnalytics({
  token
}) {

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadStats() {

    setLoading(true);
    setError("");

    try {

      const data = await apiRequest(

        "/learning/stats",

        "GET",

        null,

        token

      );

      setStats(data);

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);

    }
  }

  useEffect(() => {

    loadStats();

  }, [token]);

  if (loading) {

    return (

      <section className="learning-analytics">

        <p>Loading your learning journey...</p>

      </section>

    );
  }

  if (error) {

    return (

      <section className="learning-analytics">

        <p className="focus-error">{error}</p>

        <button onClick={loadStats}>
          Try again
        </button>

      </section>

    );
  }

  if (!stats) return null;

  const metrics = [

    {
      label: "Quizzes completed",
      value: stats.quizzes_completed,
      icon: ListChecks,
      color: "lavender"
    },

    {
      label: "Quiz accuracy",
      value: stats.total_questions
        ? `${stats.quiz_accuracy}%`
        : "—",
      icon: Target,
      color: "mint"
    },

    {
      label: "Cards in saved sets",
      value: stats.cards_in_saved_sets,
      icon: Layers,
      color: "peach"
    },

    {
      label: "Cards understood",
      value: stats.cards_understood,
      icon: Brain,
      color: "rose"
    }

  ];

  const trend = stats.quiz_trend || [];

  const performance =
    stats.document_performance || [];

  const recent = stats.recent_activity || [];

  return (

    <section className="learning-analytics">

      {/* HERO */}

      <div className="learning-analytics-hero">

        <div>

          <span>✦ YOUR PERSONAL LEARNING STORY</span>

          <h2>Little steps, big discoveries.</h2>

          <p>
            Explore your revision journey
            and celebrate what you have learned.
          </p>

        </div>

        <Brain size={75} strokeWidth={1.2} />

      </div>

      {/* SECTION HEADING */}

      <div className="learning-section-heading">

        <div>

          <h2>Your Learning Journey</h2>

          <p>Statistics from saved revision activities</p>

        </div>

        <button onClick={loadStats}>
          <RefreshCw size={16} />
          Refresh
        </button>

      </div>

      {/* STATISTICS */}

      <div className="learning-metrics">

        {metrics.map(metric => {

          const Icon = metric.icon;

          return (

            <article
              key={metric.label}
              className={
                `learning-metric ${metric.color}`
              }
            >

              <div className="learning-metric-icon">

                <Icon size={27} />

              </div>

              <strong>{metric.value}</strong>

              <span>{metric.label}</span>

            </article>

          );

        })}

      </div>

      <div className="learning-charts">

        {/* QUIZ PERFORMANCE CHART */}

        <article className="learning-chart-card">

          <h3>
            <TrendingUp size={22} />
            Quiz Performance
          </h3>

          <p>Your latest saved quiz attempts</p>

          {trend.length === 0 ? (

            <div className="learning-empty">

              <ListChecks size={40} />

              <p>
                Complete and save your first quiz
                to see your performance here.
              </p>

            </div>

          ) : (

            <div className="learning-bar-chart">

              {trend.map((attempt, index) => (

                <div
                  className="learning-chart-column"
                  key={attempt.id}
                >

                  <strong>
                    {attempt.percentage}%
                  </strong>

                  <div className="learning-bar-track">

                    <div
                      className="learning-bar-fill"
                      style={{
                        height: `${attempt.percentage}%`
                      }}
                    />

                  </div>

                  <span>

                    Quiz {index + 1}

                  </span>

                </div>

              ))}

            </div>

          )}

        </article>

        {/* DOCUMENT PERFORMANCE */}

        <article className="learning-chart-card">

          <h3>

            <BookOpen size={22} />

            Document Performance

          </h3>

          <p>Quiz accuracy by study document</p>

          {performance.length === 0 ? (

            <div className="learning-empty">

              <BookOpen size={40} />

              <p>
                Your document-wise statistics
                will appear after saving a quiz.
              </p>

            </div>

          ) : (

            <div className="learning-document-list">

              {performance.map((item, index) => (

                <div
                  className="learning-document-row"
                  key={item.name}
                >

                  <div className="document-row-heading">

                    <span>{item.name}</span>

                    <strong>{item.accuracy}%</strong>

                  </div>

                  <div className="document-progress">

                    <div

                      style={{

                        width: `${item.accuracy}%`,

                        background: [
                          "#9276ce",
                          "#78ad92",
                          "#d2ae78",
                          "#c58da6"
                        ][index % 4]

                      }}

                    />

                  </div>

                  <small>

                    {item.attempts} saved quiz attempts

                  </small>

                </div>

              ))}

            </div>

          )}

        </article>

      </div>

      {/* REVISION RECOMMENDATION */}

      <article className="learning-recommendation">

        <div className="recommendation-icon">

          <Lightbulb size={29} />

        </div>

        <div>

          <h3>A little direction</h3>

          <p>{stats.recommendation}</p>

          <small>
            Based on your saved quiz results
          </small>

        </div>

      </article>

      {/* LEARNING HISTORY */}

      <article className="learning-history">

        <h3>

          <History size={22} />

          Recent Learning Activity

        </h3>

        {recent.length === 0 ? (

          <div className="learning-empty">

            <History size={35} />

            <p>No saved learning activities yet.</p>

          </div>

        ) : (

          <div className="learning-history-list">

            {recent.map(item => (

              <div
                className="learning-history-row"
                key={item.id}
              >

                <div className={
                  `history-icon ${item.mode}`
                }>

                  {item.mode === "quiz"
                    ? <ListChecks size={22} />
                    : <Layers size={22} />
                  }

                </div>

                <div className="history-details">

                  <strong>

                    {item.mode === "quiz"
                      ? "Practice quiz"
                      : "Flashcard revision"
                    }

                  </strong>

                  <span>{item.document_name}</span>

                  <small>

                    {item.created_at
                      ? new Date(
                          item.created_at
                        ).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata"
                        })
                      : ""
                    }

                  </small>

                </div>

                <div className="history-score">

                  <strong>

                    {item.score}/{item.total}

                  </strong>

                  <span>

                    {item.mode === "quiz"
                      ? `${item.percentage}% correct`
                      : "Marked understood"
                    }

                  </span>

                </div>

              </div>

            ))}

          </div>

        )}

      </article>

    </section>

  );
}