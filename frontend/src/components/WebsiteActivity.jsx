
import { useState, useEffect, useRef } from "react";

import {
  Globe,
  Monitor,
  ShieldCheck,
  Link2,
  Unlink,
  RefreshCw,
  BookOpen,
  Gamepad2,
  Target,
  HelpCircle,
  Brain,
  CheckCircle2
} from "lucide-react";

import { apiRequest } from "../services/api";

import WebsiteHistory from "./WebsiteHistory";


import "./WebsiteActivity.css";


// ==========================================
// CHROME EXTENSION CONFIGURATION
// ==========================================

const EXTENSION_ID =
  "efedgjeihfpeoaofojoakcbplbjcpejn";


// ==========================================
// BERT CLASSIFICATION CATEGORIES
// ==========================================

const categories = [
  {
    name: "Educational",
    description:
      "Tutorials, courses and learning resources",
    icon: BookOpen,
    color: "educational"
  },
  {
    name: "Entertainment",
    description:
      "Games, movies and entertainment content",
    icon: Gamepad2,
    color: "entertainment"
  },
  {
    name: "Focus Support",
    description:
      "Study timers and focus-support resources",
    icon: Target,
    color: "focus"
  },
  {
    name: "Uncertain",
    description:
      "Content requiring further clarification",
    icon: HelpCircle,
    color: "uncertain"
  }
];


// ==========================================
// FORMAT DATE AND TIME
// ==========================================

function formatDate(value) {

  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString(
    "en-IN",
    {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata"
    }
  );

}


// ==========================================
// WEBSITE ACTIVITY COMPONENT
// ==========================================

export default function WebsiteActivity({ token }) {

  const [connection, setConnection] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  const mountedRef = useRef(false);

  const busyRef = useRef(false);

  const tokenRef = useRef(token);

  tokenRef.current = token;


  // ========================================
  // COMPONENT LIFECYCLE
  // ========================================

  useEffect(() => {

    mountedRef.current = true;

    return () => {

      mountedRef.current = false;

    };

  }, []);


  // ========================================
  // RESET CONNECTION ON ACCOUNT CHANGE
  // ========================================

  useEffect(() => {

    setConnection(null);
    setMessage("");
    setError("");
    setBusy(false);

    busyRef.current = false;

  }, [token]);


  // ========================================
  // CHECK EXTENSION CONNECTION
  // ========================================

  useEffect(() => {

    if (!token) {

      setConnection(null);
      setLoading(false);
      setError("Please sign in again.");

      return;

    }

    let cancelled = false;
    let timer = null;

    setLoading(true);


    async function checkConnection() {

      if (cancelled) return;

      // Avoid checking connection status
      // during connect or disconnect.

      if (busyRef.current) {

        timer = setTimeout(
          checkConnection,
          5000
        );

        return;

      }

      try {

        const data = await apiRequest(

          "/website/extension/status",

          "GET",

          null,

          token

        );

        if (cancelled) return;

        if (
          !data ||
          typeof data.connected !== "boolean"
        ) {

          throw new Error(
            "Unexpected extension status response."
          );

        }

        if (!busyRef.current) {

          setConnection(data);

          setError("");

        }

      } catch (err) {

        if (cancelled) return;

        if (!busyRef.current) {

          setConnection(null);

          setError(
            err.message ||
            "Unable to check extension connection."
          );

        }

      } finally {

        if (!cancelled) {

          setLoading(false);

          timer = setTimeout(
            checkConnection,
            5000
          );

        }

      }

    }


    checkConnection();


    return () => {

      cancelled = true;

      clearTimeout(timer);

    };

  }, [token, refreshKey]);


  // ========================================
  // SINGLE-CLICK CHROME EXTENSION CONNECTION
  // ========================================

  async function connectExtension() {

    if (busyRef.current || !token) {
      return;
    }

    const currentToken = token;

    busyRef.current = true;

    setBusy(true);
    setError("");
    setMessage("");


    try {

      // Check whether Chrome extension
      // communication is available.

      if (!window.chrome?.runtime?.sendMessage) {

        throw new Error(

          "Please install and enable the Focus " +
          "Chrome extension, then refresh this page."

        );

      }


      // Generate authorization internally.

      const data = await apiRequest(

        "/website/extension/authorize",

        "POST",

        null,

        currentToken

      );

      if (
        !mountedRef.current ||
        tokenRef.current !== currentToken
      ) {
        return;
      }

      if (!data?.authorization_code) {

        throw new Error(
          "Unable to authorize extension."
        );

      }


      // Send authorization directly
      // to the Chrome extension.

      const result = await new Promise(

        (resolve, reject) => {

          const timeout = setTimeout(() => {

            reject(
              new Error(
                "Extension connection timed out. " +
                "Refresh the connection status."
              )
            );

          }, 15000);


          try {

            window.chrome.runtime.sendMessage(

              EXTENSION_ID,

              {
                type: "CONNECT_FOCUS",
                code: data.authorization_code
              },

              response => {

                clearTimeout(timeout);

                const runtimeError =
                  window.chrome.runtime.lastError;

                if (runtimeError) {

                  reject(
                    new Error(runtimeError.message)
                  );

                  return;

                }

                resolve(response);

              }

            );

          } catch (err) {

            clearTimeout(timeout);

            reject(err);

          }

        }

      );


      if (!result?.success) {

        throw new Error(

          result?.error ||
          "Unable to connect extension."

        );

      }

      if (
        !mountedRef.current ||
        tokenRef.current !== currentToken
      ) {
        return;
      }


      // Refresh actual backend connection status.

      setMessage(
        "Chrome extension connected successfully!"
      );

      setRefreshKey(previous => previous + 1);


    } catch (err) {

      if (
        mountedRef.current &&
        tokenRef.current === currentToken
      ) {

        setError(

          err.message ||
          "Unable to connect Chrome extension."

        );

      }

    } finally {

      if (
        mountedRef.current &&
        tokenRef.current === currentToken
      ) {

        busyRef.current = false;

        setBusy(false);

      }

    }

  }


  // ========================================
  // DISCONNECT EXTENSION
  // ========================================

  async function disconnectExtension() {

    if (busyRef.current || !token) {
      return;
    }

    const currentToken = token;

    busyRef.current = true;

    setBusy(true);
    setError("");
    setMessage("");


    try {

      await apiRequest(

        "/website/extension/disconnect",

        "POST",

        null,

        currentToken

      );


      if (
        !mountedRef.current ||
        tokenRef.current !== currentToken
      ) {
        return;
      }


      setConnection({
        connected: false
      });

      setMessage(
        "Extension authorization revoked."
      );

      setRefreshKey(previous => previous + 1);


    } catch (err) {

      if (
        mountedRef.current &&
        tokenRef.current === currentToken
      ) {

        setError(

          err.message ||
          "Unable to disconnect extension."

        );

      }

    } finally {

      if (
        mountedRef.current &&
        tokenRef.current === currentToken
      ) {

        busyRef.current = false;

        setBusy(false);

      }

    }

  }


  // ========================================
  // CONNECTION STATUS
  // ========================================

  const connected =
    connection?.connected === true;


  // ========================================
  // MAIN USER INTERFACE
  // ========================================

  return (

    <div className="website-activity">


      {/* ===================================
          PAGE HEADING
      =================================== */}

      <div className="website-activity-heading">

        <div className="website-heading-icon">

          <Globe size={30} />

        </div>

        <div>

          <h2>Website Activity</h2>

          <p>

            Understand your digital learning
            resources with AI-powered classification.

          </p>

        </div>

      </div>


      {/* ===================================
          EXTENSION CONNECTION CARD
      =================================== */}

      <section className="website-connection-card">

        <div className="website-connection-header">

          <div className="website-chrome-icon">

            <Monitor size={38} />

          </div>


          <div className="website-connection-details">

            <h3>Focus Chrome Extension</h3>

            <span

              className={
                connected
                  ? "website-status connected"
                  : "website-status disconnected"
              }

            >

              <span className="website-status-dot" />

              {

                loading

                  ? "Checking connection..."

                  : connection === null

                    ? "Connection unavailable"

                    : connected

                      ? "Connected to your account"

                      : "Not connected"

              }

            </span>

          </div>


          {/* REFRESH CONNECTION */}

          <button

            type="button"

            className="website-refresh-button"

            title="Refresh connection"

            aria-label="Refresh connection"

            disabled={busy}

            onClick={() =>
              setRefreshKey(
                previous => previous + 1
              )
            }

          >

            <RefreshCw size={19} />

          </button>

        </div>


        <p className="website-muted">

          Connect your extension using your existing
          Smart Study account. No second password required.

        </p>


        {/* =================================
            NOT CONNECTED
        ================================= */}

        {!connected && (

          <button

            type="button"

            className="website-primary-button"

            onClick={connectExtension}

            disabled={busy || loading || !token}

          >

            <Link2 size={18} />

            {
              busy
                ? "Connecting extension..."
                : "Connect Chrome Extension"
            }

          </button>

        )}


        {/* =================================
            CONNECTED DETAILS
        ================================= */}

        {connected && (

          <div className="website-connected-panel">


            <div className="website-connected-title">

              <CheckCircle2 size={23} />

              Extension successfully authorized

            </div>


            {/* CONNECTION DATE */}

            <div className="website-detail-row">

              <span>Connected at</span>

              <strong>

                {formatDate(
                  connection.connected_at
                )}

              </strong>

            </div>


            {/* AUTHORIZATION EXPIRY */}

            <div className="website-detail-row">

              <span>Authorization expires</span>

              <strong>

                {formatDate(
                  connection.expires_at
                )}

              </strong>

            </div>


            {/* EXTENSION PERMISSION */}

            <div className="website-detail-row">

              <span>Permission</span>

              <strong>

                Website classification and
                personal session summaries

              </strong>

            </div>


            {/* DISCONNECT BUTTON */}

            <button

              type="button"

              className="website-secondary-button"

              onClick={disconnectExtension}

              disabled={busy}

            >

              <Unlink size={17} />

              {

                busy

                  ? "Disconnecting..."

                  : "Disconnect Extension"

              }

            </button>

          </div>

        )}


        {/* SUCCESS MESSAGE */}

        {message && (

          <p
            className="website-message"
            role="status"
          >

            {message}

          </p>

        )}


        {/* ERROR MESSAGE */}

        {error && (

          <p
            className="website-error"
            role="alert"
          >

            {error}

          </p>

        )}

      </section>


      {/* ===================================
          SAVED WEBSITE ACTIVITY HISTORY

          Displays actual saved personal
          session data from PostgreSQL.
      =================================== */}

      <WebsiteHistory

        key={token || "signed-out"}

        token={token}

      />


      {/* ===================================
          NEW PRIVATE SUMMARY INTERFACE

          Allows the student to prepare,
          review and manage personal drafts.
      =================================== */}

      
      {/* ===================================
          BERT MODEL INFORMATION
      =================================== */}

      <section className="website-model-card">

        <div className="website-model-icon">

          <Brain size={32} />

        </div>

        <div>

          <h3>AI Classification Engine</h3>

          <p>

            Frozen BERT + Logistic Regression

          </p>

          <div className="website-model-tags">

            <span>BERT Base</span>

            <span>768-dimensional embeddings</span>

            <span>4 categories</span>

          </div>

        </div>

      </section>


      {/* ===================================
          CLASSIFICATION CATEGORIES
      =================================== */}

      <h3 className="website-section-title">

        Classification Categories

      </h3>


      <div className="website-category-grid">

        {categories.map(category => {

          const Icon = category.icon;

          return (

            <div

              key={category.name}

              className={
                `website-category-card ${category.color}`
              }

            >

              <Icon size={29} />

              <h3>{category.name}</h3>

              <p>{category.description}</p>

            </div>

          );

        })}

      </div>


      {/* ===================================
          PRIVACY INFORMATION
      =================================== */}

      <section className="website-privacy-card">

        <ShieldCheck size={29} />

        <div>

          <h4>Your activity, your choice</h4>

          <p>

            Classify public webpages you select.
            Your saved personal session summaries
            are available in Website Activity Insights.

            You can disconnect your extension or
            delete saved sessions at any time.

            Private messages, passwords and personal
            account content should never be submitted
            for classification.

            Your personal website activity remains
            private. Prepared learning summaries
            are optional and student-controlled.

          </p>

        </div>

      </section>

    </div>

  );

}
