
import { useState, useRef } from "react";

import {
  Save,
  Trash2,
  CheckCircle,
  ShieldCheck
} from "lucide-react";

import { apiRequest } from "../services/api";

import "./SaveFocusSession.css";


export default function SaveFocusSession({
  stats,
  warningCount = 0,
  token,
  onDiscard
}) {

  const sessionKeyRef = useRef(null);
  const savingRef = useRef(false);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [discarded, setDiscarded] = useState(false);
  const [error, setError] = useState("");


  // ========================================
  // SAVE SESSION TO POSTGRESQL
  // ========================================

  async function saveSession() {

    if (savingRef.current || saved || discarded) {
      return;
    }

    if (!stats || stats.monitoringMs < 1000) {

      setError(
        "Monitor for at least one second before saving."
      );

      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError("");

    try {

      if (!sessionKeyRef.current) {

        sessionKeyRef.current = crypto.randomUUID();

      }


      // Convert milliseconds into integers.

      const monitoringMs = Math.floor(
        stats.monitoringMs
      );

      const phoneVisibleMs = Math.min(
        monitoringMs,
        Math.max(0, Math.floor(stats.phoneVisibleMs))
      );

      const noPhoneMs = Math.min(
        monitoringMs - phoneVisibleMs,
        Math.max(0, Math.floor(stats.noPhoneMs))
      );

      // Preserve the exact duration total.

      const unknownMs =
        monitoringMs -
        phoneVisibleMs -
        noPhoneMs;


      const payload = {

        session_key: sessionKeyRef.current,

        monitoring_ms: monitoringMs,

        phone_visible_ms: phoneVisibleMs,

        no_phone_ms: noPhoneMs,

        unknown_ms: unknownMs,

        warning_count: warningCount

      };


      const result = await apiRequest(

        "/focus/sessions",

        "POST",

        payload,

        token

      );


      console.log(
        "Focus session saved:",
        result.id
      );

      setSaved(true);

    } catch (err) {

      setError(
        err.message || "Unable to save session."
      );

    } finally {

      savingRef.current = false;

      setSaving(false);

    }
  }


  // ========================================
  // DISCARD SESSION
  // ========================================

  function discardSession() {

    if (savingRef.current || saved) return;

    setDiscarded(true);

    setError("");

    onDiscard?.();

  }


  // ========================================
  // EMPTY SESSION
  // ========================================

  if (!stats || stats.monitoringMs < 1000) {
    return null;
  }


  // ========================================
  // SAVED STATE
  // ========================================

  if (saved) {

    return (

      <div className="focus-save-success">

        <CheckCircle size={30} />

        <div>

          <h3>Session saved successfully!</h3>

          <p>
            Your statistics are now available
            in your private focus history.
          </p>

        </div>

      </div>

    );
  }


  // ========================================
  // DISCARDED STATE
  // ========================================

  if (discarded) {

    return (

      <div className="focus-save-success">

        <CheckCircle size={28} />

        <div>

          <h3>Session discarded</h3>

          <p>No session statistics were saved.</p>

        </div>

      </div>

    );
  }


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section className="focus-save-card">

      <h3>Monitoring session completed</h3>

      <p>
        Would you like to keep this session
        in your personal focus history?
      </p>


      <div className="focus-save-actions">

        <button

          type="button"

          className="focus-primary"

          onClick={saveSession}

          disabled={saving}

        >

          <Save size={19} />

          {saving
            ? "Saving..."
            : "Save session"}

        </button>


        <button

          type="button"

          className="focus-secondary"

          onClick={discardSession}

          disabled={saving}

        >

          <Trash2 size={19} />

          Discard session

        </button>

      </div>


      {error && (

        <div
          className="focus-error"
          role="alert"
        >

          {error}

        </div>

      )}


      <div className="focus-save-privacy">

        <ShieldCheck size={22} />

        <span>
          Saving is optional. These statistics
          remain private to your student account.
        </span>

      </div>

    </section>

  );
}

