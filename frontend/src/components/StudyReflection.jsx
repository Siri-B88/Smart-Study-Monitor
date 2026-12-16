
import { useState, useEffect } from "react";

import {
  BookOpen,
  MessageSquare,
  Lock,
  Share2,
  Trash2,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  Send
} from "lucide-react";

import { apiRequest } from "../services/api";

import "./StudyReflection.css";


// ==========================================
// FORMAT REFLECTION DATE
// ==========================================

function formatDate(value) {

  return new Date(value).toLocaleString(
    "en-IN",
    {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata"
    }
  );
}


// ==========================================
// STUDENT REFLECTION COMPONENT
// ==========================================

export default function StudyReflection({ token }) {

  const [reflection, setReflection] =
    useState("");

  const [reflections, setReflections] =
    useState([]);

  const [parents, setParents] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [busyId, setBusyId] =
    useState(null);

  const [selectedParents, setSelectedParents] =
    useState({});

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);


  // ========================================
  // LOAD REFLECTIONS AND CONNECTED PARENTS
  // ========================================

  useEffect(() => {

    let cancelled = false;

    async function loadData() {

      setLoading(true);

      setError("");

      try {

        const [reflectionData, parentData] =
          await Promise.all([

            apiRequest(
              "/student/reflections",
              "GET",
              null,
              token
            ),

            apiRequest(
              "/student/linked-parents",
              "GET",
              null,
              token
            )

          ]);


        if (!cancelled) {

          setReflections(
            Array.isArray(reflectionData)
              ? reflectionData
              : []
          );

          setParents(
            Array.isArray(parentData)
              ? parentData
              : []
          );

        }

      } catch (err) {

        if (!cancelled) {

          setReflections([]);

          setParents([]);

          setError(
            err.message ||
            "Unable to load reflections."
          );

        }

      } finally {

        if (!cancelled) {

          setLoading(false);

        }

      }

    }


    loadData();


    return () => {

      cancelled = true;

    };

  }, [token, refreshKey]);


  // ========================================
  // CREATE PRIVATE REFLECTION
  // ========================================

  async function saveReflection(event) {

    event.preventDefault();

    if (saving) return;

    const content = reflection.trim();

    if (!content) {

      setError("Please write a reflection first.");

      return;

    }


    setSaving(true);

    setError("");

    setMessage("");


    try {

      const saved = await apiRequest(

        "/student/reflections",

        "POST",

        {
          reflection: content
        },

        token

      );


      setReflections(previous => [

        saved,

        ...previous

      ]);


      setReflection("");

      setMessage(
        "Your reflection was saved privately."
      );

    } catch (err) {

      setError(
        err.message ||
        "Unable to save reflection."
      );

    } finally {

      setSaving(false);

    }

  }


  // ========================================
  // SHARE OR UNSHARE REFLECTION
  // ========================================

  async function updateSharing(
    reflectionId,
    linkId
  ) {

    if (busyId !== null) return;


    if (linkId !== null) {

      const parent = parents.find(

        item =>
          item.link_id === Number(linkId)

      );


      if (!parent) {

        setError("Select an available parent.");

        return;

      }


      const confirmed = window.confirm(

        `Share this entire reflection with ${parent.name}? ` +
        "They will be able to read its contents. " +
        "You can stop sharing later."

      );


      if (!confirmed) return;

    }


    setBusyId(reflectionId);

    setError("");

    setMessage("");


    try {

      const updated = await apiRequest(

        `/student/reflections/${reflectionId}/share`,

        "PATCH",

        {
          link_id: linkId === null
            ? null
            : Number(linkId)
        },

        token

      );


      setReflections(previous =>

        previous.map(item =>

          item.id === reflectionId

            ? updated

            : item

        )

      );


      setMessage(

        linkId === null

          ? "Sharing stopped. Your reflection is private again."

          : "Reflection shared with your selected parent."

      );

    } catch (err) {

      setError(
        err.message ||
        "Unable to update sharing."
      );

    } finally {

      setBusyId(null);

    }

  }


  // ========================================
  // DELETE REFLECTION
  // ========================================

  async function deleteReflection(id) {

    if (busyId !== null) return;


    const confirmed = window.confirm(

      "Delete this reflection permanently?"

    );


    if (!confirmed) return;


    setBusyId(id);

    setError("");

    setMessage("");


    try {

      await apiRequest(

        `/student/reflections/${id}`,

        "DELETE",

        null,

        token

      );


      setReflections(previous =>

        previous.filter(

          item => item.id !== id

        )

      );


      setMessage(
        "Reflection deleted successfully."
      );

    } catch (err) {

      setError(
        err.message ||
        "Unable to delete reflection."
      );

    } finally {

      setBusyId(null);

    }

  }


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section className="reflection-page">


      {/* HEADER */}

      <header className="reflection-header">

        <div className="reflection-heading-icon">

          <BookOpen size={30} />

        </div>


        <div>

          <span className="reflection-eyebrow">

            YOUR PERSONAL LEARNING JOURNAL

          </span>

          <h2>My Study Reflections</h2>

          <p>

            Take a moment to reflect on your learning.

          </p>

        </div>


        <button

          type="button"

          className="reflection-refresh"

          disabled={
            loading ||
            saving ||
            busyId !== null
          }

          onClick={() =>

            setRefreshKey(previous => previous + 1)

          }

          aria-label="Refresh reflections"

        >

          <RefreshCw size={20} />

        </button>

      </header>


      {/* ERROR MESSAGE */}

      {error && (

        <div
          className="reflection-error"
          role="alert"
        >

          {error}

        </div>

      )}


      {/* SUCCESS MESSAGE */}

      {message && (

        <div
          className="reflection-success"
          role="status"
        >

          <CheckCircle2 size={20} />

          {message}

        </div>

      )}


      {/* WRITE NEW REFLECTION */}

      <article className="reflection-panel">

        <div className="reflection-panel-heading">

          <MessageSquare size={23} />

          <div>

            <h3>

              How was your study experience today?

            </h3>

            <p>

              Write about what you learned, what helped
              you concentrate, or anything you would
              like to improve.

            </p>

          </div>

        </div>


        <form onSubmit={saveReflection}>

          <textarea

            className="reflection-textarea"

            placeholder={
              "Today I learned..."
            }

            value={reflection}

            maxLength={1000}

            aria-label="Write your study reflection"

            onChange={event =>

              setReflection(event.target.value)

            }

            disabled={saving}

          />


          <div className="reflection-form-footer">

            <span>

              {reflection.length}/1000 characters

            </span>


            <button

              type="submit"

              className="reflection-primary"

              disabled={
                saving ||
                loading ||
                !reflection.trim()
              }

            >

              <Send size={17} />

              {saving

                ? "Saving..."

                : "Save reflection"

              }

            </button>

          </div>

        </form>


        <div className="reflection-privacy">

          <Lock size={16} />

          Your reflections are private until you
          explicitly choose to share them.

        </div>

      </article>


      {/* REFLECTION HISTORY */}

      <article className="reflection-panel">

        <div className="reflection-panel-heading">

          <BookOpen size={24} />

          <div>

            <h3>Previous Reflections</h3>

            <p>

              Your personal learning experiences.

            </p>

          </div>

        </div>


        {loading ? (

          <div className="reflection-empty">

            Loading your reflections...

          </div>

        ) : reflections.length === 0 ? (

          <div className="reflection-empty">

            <BookOpen size={36} />

            <h4>No reflections yet</h4>

            <p>

              You can write your first reflection above.

            </p>

          </div>

        ) : (

          <div className="reflection-history">

            {reflections.map(item => {

              const sharedParent = parents.find(

                parent =>

                  parent.link_id ===
                  item.shared_link_id

              );


              const isShared = Boolean(sharedParent);


              return (

                <div

                  key={item.id}

                  className="reflection-item"

                >

                  <div className="reflection-item-header">

                    <span>

                      {formatDate(item.created_at)}

                    </span>


                    <div

                      className={
                        `reflection-status ${
                          isShared
                            ? "shared"
                            : "private"
                        }`
                      }

                    >

                      {isShared ? (

                        <>

                          <Share2 size={13} />

                          Shared with {sharedParent.name}

                        </>

                      ) : (

                        <>

                          <Lock size={13} />

                          Private

                        </>

                      )}

                    </div>

                  </div>


                  <p className="reflection-content">

                    {item.reflection}

                  </p>


                  <div className="reflection-actions">

                    {item.shared_link_id !== null ? (

                      <button

                        type="button"

                        className="reflection-secondary"

                        disabled={busyId !== null}

                        onClick={() =>

                          updateSharing(item.id, null)

                        }

                      >

                        <Lock size={16} />

                        Stop sharing

                      </button>

                    ) : parents.length > 0 ? (

                      <>

                        <select

                          className="reflection-select"

                          value={
                            selectedParents[item.id] || ""
                          }

                          disabled={busyId !== null}

                          aria-label="Choose a parent"

                          onChange={event =>

                            setSelectedParents(previous => ({

                              ...previous,

                              [item.id]: event.target.value

                            }))

                          }

                        >

                          <option value="">

                            Choose a parent

                          </option>


                          {parents.map(parent => (

                            <option

                              key={parent.link_id}

                              value={parent.link_id}

                            >

                              {parent.name}

                            </option>

                          ))}

                        </select>


                        <button

                          type="button"

                          className="reflection-secondary"

                          disabled={
                            busyId !== null ||
                            !selectedParents[item.id]
                          }

                          onClick={() =>

                            updateSharing(

                              item.id,

                              selectedParents[item.id]

                            )

                          }

                        >

                          <Share2 size={16} />

                          Share

                        </button>

                      </>

                    ) : (

                      <span className="reflection-note">

                        No connected parents.

                      </span>

                    )}


                    <button

                      type="button"

                      className="reflection-delete"

                      disabled={busyId !== null}

                      onClick={() =>

                        deleteReflection(item.id)

                      }

                      aria-label="Delete reflection"

                    >

                      <Trash2 size={18} />

                    </button>

                  </div>

                </div>

              );

            })}

          </div>

        )}

      </article>


      {/* PRIVACY INFORMATION */}

      <article className="reflection-privacy-panel">

        <ShieldCheck size={30} />


        <div>

          <h3>Your journal belongs to you.</h3>

          <p>

            Sharing is optional. You can choose what
            to write, whom to share it with, or keep
            your reflections private. Stopping sharing
            prevents future access through this application.

          </p>

        </div>

      </article>

    </section>

  );
}
