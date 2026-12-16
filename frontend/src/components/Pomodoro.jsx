
import { useState, useEffect, useRef } from "react";
import {
  Timer,
  Play,
  Pause,
  RotateCcw,
  Coffee,
  Sparkles
} from "lucide-react";

import { apiRequest } from "../services/api";

const durations = {
  focus: 25,
  short: 5,
  long: 15
};


export function usePomodoro(token, onSaved) {

  const [mode, setMode] = useState("focus");
  const [duration, setDuration] = useState(25);
  const [seconds, setSeconds] = useState(1500);
  const [deadline, setDeadline] = useState(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(null);

  const sessionKey = useRef(null);
  const savingRef = useRef(false);

  const running = deadline !== null;


  async function saveSession(session) {

    if (savingRef.current) return;

    savingRef.current = true;
    setSaving(true);
    setError("");

    try {
      await apiRequest(
        "/study/sessions",
        "POST",
        session,
        token
      );

      setPending(null);

      setMessage(
        "Session saved! Enjoy a refreshing break."
      );

      onSaved();

    } catch (err) {

      setError(
        "Could not save session: " + err.message
      );

    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }


  useEffect(() => {

    if (deadline === null) return;

    const interval = setInterval(() => {

      const remaining = Math.max(
        0,
        Math.ceil((deadline - Date.now()) / 1000)
      );

      setSeconds(remaining);

      if (remaining === 0) {

        clearInterval(interval);
        setDeadline(null);

        if (mode === "focus") {

          const session = {
            session_key: sessionKey.current,
            duration_seconds: duration * 60
          };

          setPending(session);

          saveSession(session);

        } else {

          setMessage(
            "Break completed. Continue whenever you are ready."
          );
        }
      }

    }, 200);

    return () => clearInterval(interval);

  }, [deadline, mode, duration, token]);


  function changeMode(newMode) {

    if (running || pending || saving) return;

    setMode(newMode);
    setDuration(durations[newMode]);
    setSeconds(durations[newMode] * 60);

    sessionKey.current = null;

    setMessage("");
    setError("");
  }


  function changeDuration(value) {

    if (running || pending || saving) return;

    const minutes = Number(value);

    setDuration(minutes);
    setSeconds(minutes * 60);

    sessionKey.current = null;

    setMessage("");
    setError("");
  }


  function toggleTimer() {

    if (saving || pending || seconds === 0) return;

    if (running) {

      setSeconds(
        Math.max(
          1,
          Math.ceil((deadline - Date.now()) / 1000)
        )
      );

      setDeadline(null);

    } else {

      if (!sessionKey.current) {
        sessionKey.current = crypto.randomUUID();
      }

      setMessage("");

      setDeadline(
        Date.now() + seconds * 1000
      );
    }
  }


  function resetTimer() {

    if (saving || pending) return;

    setDeadline(null);
    setSeconds(duration * 60);

    sessionKey.current = null;

    setMessage("");
    setError("");
  }


  return {
    mode,
    duration,
    seconds,
    running,
    message,
    error,
    saving,
    pending,
    changeMode,
    changeDuration,
    toggleTimer,
    resetTimer,
    retrySave: () => {
      if (pending) saveSession(pending);
    }
  };
}


export default function Pomodoro({ timer }) {

  const minutes = String(
    Math.floor(timer.seconds / 60)
  ).padStart(2, "0");

  const seconds = String(
    timer.seconds % 60
  ).padStart(2, "0");

  const progress =
    timer.seconds / (timer.duration * 60) * 100;

  const options = timer.mode === "focus"
    ? [1, 10, 15, 20, 25, 30, 40, 45]
    : timer.mode === "short"
      ? [5, 10, 15]
      : [15, 20, 25, 30];

  const locked = Boolean(
    timer.running || timer.saving || timer.pending
  );

  return (

    <section className="student-card advanced-pomodoro">

      <h3>
        <Timer size={22} />
        Your Focus Sanctuary
      </h3>

      <div className="pomodoro-modes">

        {[
          ["focus", "Focus"],
          ["short", "Short Break"],
          ["long", "Long Break"]
        ].map(([value, label]) => (

          <button
            key={value}
            className={
              timer.mode === value
                ? "mode-active"
                : ""
            }
            disabled={locked}
            onClick={() => timer.changeMode(value)}
          >
            {label}
          </button>

        ))}

      </div>

      <div
        className={
          "timer-ring advanced-ring " +
          (timer.mode !== "focus" ? "break-ring" : "")
        }
        style={{
          "--timer-progress": `${progress}%`
        }}
      >

        <div className="timer-inner">

          {timer.mode === "focus"
            ? <Sparkles size={23} />
            : <Coffee size={23} />
          }

          <strong>{minutes}:{seconds}</strong>

          <span>
            {timer.running
              ? timer.mode === "focus"
                ? "Focusing..."
                : "Time to recharge"
              : "At your own pace"}
          </span>

        </div>

      </div>

      <div className="duration-picker">

        <label htmlFor="timer-duration">
          Duration
        </label>

        <select
          id="timer-duration"
          value={timer.duration}
          disabled={locked}
          onChange={e =>
            timer.changeDuration(e.target.value)
          }
        >

          {options.map(value => (

            <option key={value} value={value}>
              {value} min
            </option>

          ))}

        </select>

      </div>

      <div className="timer-actions">

        <button
          className="focus-primary"
          disabled={
            timer.saving ||
            !!timer.pending ||
            timer.seconds === 0
          }
          onClick={timer.toggleTimer}
        >

          {timer.running
            ? <Pause size={18} />
            : <Play size={18} />
          }

          {timer.running
            ? "Pause"
            : timer.seconds < timer.duration * 60
              ? "Resume"
              : "Start session"}

        </button>

        <button
          className="focus-secondary"
          aria-label="Reset timer"
          disabled={timer.saving || !!timer.pending}
          onClick={timer.resetTimer}
        >
          <RotateCcw size={19} />
        </button>

      </div>

      {timer.saving && (
        <p className="muted">
          Saving your study session...
        </p>
      )}

      {timer.message && (
        <div className="focus-message">
          {timer.message}
        </div>
      )}

      {timer.error && (
        <div className="focus-error">

          {timer.error}

          <button
            className="focus-secondary"
            onClick={timer.retrySave}
            disabled={timer.saving}
          >
            Retry saving
          </button>

        </div>
      )}

      <p className="pomodoro-quote">
        Small steps create meaningful progress.
      </p>

    </section>

  );
}
