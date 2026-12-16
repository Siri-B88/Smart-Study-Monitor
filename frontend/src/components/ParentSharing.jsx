import { useState, useEffect } from "react";
import {
  Users,
  ShieldCheck,
  Copy,
  Link2,
  Unlink
} from "lucide-react";

import { apiRequest } from "../services/api";

export default function ParentSharing({ token }) {

  const [code, setCode] = useState("");
  const [parents, setParents] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadParents() {

    try {

      const data = await apiRequest(
        "/student/linked-parents",
        "GET",
        null,
        token
      );

      setParents(data);

    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadParents();
  }, [token]);


  async function generateCode() {

    setError("");
    setMessage("");
    setBusy(true);

    try {

      const data = await apiRequest(
        "/student/parent-invitation",
        "POST",
        null,
        token
      );

      setCode(data.code);

      setMessage(
        "Invitation is valid for 15 minutes."
      );

    } catch (err) {

      setError(err.message);

    } finally {

      setBusy(false);
    }
  }


  async function revoke(linkId) {

    setBusy(true);
    setError("");

    try {

      await apiRequest(
        `/student/linked-parents/${linkId}`,
        "DELETE",
        null,
        token
      );

      setCode("");
      setMessage("Progress sharing stopped.");

      await loadParents();

    } catch (err) {

      setError(err.message);

    } finally {

      setBusy(false);
    }
  }


  return (

    <section className="student-card sharing-card">

      <h3>
        <Users size={22} />
        Parent Progress Sharing
      </h3>

      <div className="monitor-privacy">

        <ShieldCheck size={28} />

        <p>
          Sharing is optional. Connected parents
          can view your aggregate study duration
          and session statistics, but not your
          private notes, tasks or webcam.
        </p>

      </div>

      <button
        className="focus-primary sharing-button"
        onClick={generateCode}
        disabled={busy}
      >

        <Link2 size={18} />

        Generate invitation

      </button>

      {code && (

        <div className="invitation-box">

          <p>Your one-time invitation code</p>

          <code>{code}</code>

          <button
            className="focus-secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                setMessage("Invitation copied.");
              } catch {
                setError("Unable to copy. Select the code manually.");
              }
            }}
          >
            <Copy size={18} />
            Copy code
          </button>

        </div>

      )}

      {message && (
        <div className="focus-message">
          {message}
        </div>
      )}

      {error && (
        <div className="focus-error">
          {error}
        </div>
      )}

      <h3>Connected parents</h3>

      {parents.length === 0 && (

        <p className="muted">
          You are not sharing progress with any parent.
        </p>

      )}

      {parents.map(parent => (

        <div className="linked-parent"
          key={parent.link_id}>

          <Users size={22} />

          <strong>{parent.name}</strong>

          <button
            className="focus-secondary"
            disabled={busy}
            onClick={() => revoke(parent.link_id)}
          >

            <Unlink size={17} />
            Stop sharing

          </button>

        </div>

      ))}

    </section>

  );
}