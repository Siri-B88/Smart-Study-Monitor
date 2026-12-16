
import {
  Clock,
  Smartphone,
  Timer,
  Volume2,
  ShieldCheck
} from "lucide-react";

import "./FocusInsights.css";


function formatTime(milliseconds) {

  const seconds = Math.floor(
    milliseconds / 1000
  );

  const hours = Math.floor(
    seconds / 3600
  );

  const minutes = Math.floor(
    (seconds % 3600) / 60
  );

  const remainingSeconds =
    seconds % 60;

  return (

    (hours > 0 ? `${hours}h ` : "") +

    `${minutes}m ${remainingSeconds}s`

  );
}


export default function FocusInsights({
  stats,
  warningCount = 0
}) {

  const {
    monitoringMs = 0,
    phoneVisibleMs = 0,
    noPhoneMs = 0,
    unknownMs = 0
  } = stats || {};


  const total = Math.max(
    1,
    monitoringMs
  );


  const phonePercentage =
    phoneVisibleMs / total * 100;

  const noPhonePercentage =
    noPhoneMs / total * 100;

  const unknownPercentage =
    unknownMs / total * 100;


  const metrics = [

    {
      label: "Monitoring duration",
      value: formatTime(monitoringMs),
      icon: Clock,
      color: "lavender"
    },

    {
      label: "Phone visible duration",
      value: formatTime(phoneVisibleMs),
      icon: Smartphone,
      color: "peach"
    },

    {
      label: "No phone detected",
      value: formatTime(noPhoneMs),
      icon: Timer,
      color: "mint"
    },

    {
      label: "Audio reminders",
      value: warningCount,
      icon: Volume2,
      color: "rose"
    }

  ];


  return (

    <section className="focus-insights">

      <header className="focus-insights-heading">

        <span>PERSONAL STUDY INSIGHTS</span>

        <h2>Focus Insights</h2>

        <p>
          Understand your current monitoring session.
        </p>

      </header>


      <div className="insight-metrics">

        {metrics.map(metric => {

          const Icon = metric.icon;

          return (

            <article
              key={metric.label}
              className={
                `insight-metric ${metric.color}`
              }
            >

              <Icon size={25} />

              <strong>{metric.value}</strong>

              <span>{metric.label}</span>

            </article>

          );

        })}

      </div>


      <article className="insight-breakdown">

        <h3>Phone Visibility Breakdown</h3>


        <div className="insight-progress-track">

          <div
            className="insight-no-phone"
            style={{
              width: `${noPhonePercentage}%`
            }}
          />

          <div
            className="insight-phone"
            style={{
              width: `${phonePercentage}%`
            }}
          />

          <div
            className="insight-unknown"
            style={{
              width: `${unknownPercentage}%`
            }}
          />

        </div>


        <div className="insight-legend">

          <div>

            <span className="legend-mint" />

            No phone detected

            <strong>
              {noPhonePercentage.toFixed(1)}%
            </strong>

          </div>


          <div>

            <span className="legend-peach" />

            Phone visible

            <strong>
              {phonePercentage.toFixed(1)}%
            </strong>

          </div>


          <div>

            <span className="legend-grey" />

            Unknown time

            <strong>
              {unknownPercentage.toFixed(1)}%
            </strong>

          </div>

        </div>

      </article>


      <div className="insight-privacy">

        <ShieldCheck size={25} />

        <p>
          These are private session estimates.
          Phone visibility does not necessarily
          indicate phone use or distraction.
          These camera-derived statistics are
          not shared with parents.
        </p>

      </div>

    </section>

  );
}
