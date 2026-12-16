
import {
  useState,
  useEffect,
  useCallback,
  useRef
} from "react";

import ParentReports from "../components/ParentReports.jsx";

import {
  Users,
  GraduationCap,
  LogOut,
  Link2,
  RefreshCw,
  ShieldCheck
} from "lucide-react";

import { apiRequest } from "../services/api";

import "../Focus.css";


// ==========================================
// CONNECTED PARENT DASHBOARD
// ==========================================

export default function ConnectedParentDashboard({
  user,
  token,
  onLogout
}) {

  // ========================================
  // STATE
  // ========================================

  const [students, setStudents] = useState([]);

  const [selected, setSelected] = useState("");

  const [code, setCode] = useState("");

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [busy, setBusy] = useState(false);

  const [loadingStudents, setLoadingStudents] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const requestVersion = useRef(0);


  // ========================================
  // LOAD CONNECTED STUDENTS
  // ========================================

  const loadStudents = useCallback(async () => {

    const version = ++requestVersion.current;

    setRefreshing(true);

    try {

      const data = await apiRequest(
        "/parent/students",
        "GET",
        null,
        token
      );

      if (version !== requestVersion.current) {
        return false;
      }

      const connectedStudents =
        Array.isArray(data) ? data : [];

      setStudents(connectedStudents);

      setSelected(previous => {

        const stillConnected =
          connectedStudents.some(
            student =>
              String(student.id) === previous
          );

        if (stillConnected) {
          return previous;
        }

        return String(
          connectedStudents[0]?.id ?? ""
        );

      });

      setError("");

      return true;

    } catch (err) {

      if (version !== requestVersion.current) {
        return false;
      }

      setStudents([]);

      setSelected("");

      setError(
        err.message ||
        "Unable to load connected students."
      );

      return false;

    } finally {

      if (version === requestVersion.current) {

        setLoadingStudents(false);

        setRefreshing(false);

      }

    }

  }, [token]);


  // ========================================
  // INITIAL LOAD AND AUTOMATIC REFRESH
  // ========================================

  useEffect(() => {

    setStudents([]);

    setSelected("");

    setLoadingStudents(true);

    loadStudents();

    const interval = setInterval(() => {

      loadStudents();

    }, 30000);

    return () => {

      clearInterval(interval);

      requestVersion.current += 1;

    };

  }, [loadStudents]);


  // ========================================
  // CONNECT NEW STUDENT
  // ========================================

  async function connectStudent(event) {

    event.preventDefault();

    if (busy) return;

    const invitationCode = code.trim();

    if (!invitationCode) {

      setError(
        "Please enter a valid invitation code."
      );

      return;

    }

    setError("");

    setMessage("");

    setBusy(true);

    try {

      await apiRequest(
        "/parent/link-student",
        "POST",
        {
          code: invitationCode
        },
        token
      );

      setCode("");

      setMessage(
        "Student connected successfully."
      );

      await loadStudents();

    } catch (err) {

      setError(
        err.message ||
        "Unable to connect student."
      );

    } finally {

      setBusy(false);

    }

  }


  // ========================================
  // SELECTED STUDENT
  // ========================================

  const selectedStudent = students.find(

    student =>
      String(student.id) === selected

  );


  // ========================================
  // DASHBOARD UI
  // ========================================

  return (

    <div className="student-shell">


      {/* SIDEBAR */}

      <aside className="student-sidebar">

        <div className="focus-brand">

          <GraduationCap size={30} />

          focus.

        </div>

        <p className="sidebar-caption">

          PARENT PORTAL

        </p>

        <nav>

          <button

            type="button"

            className="nav-selected"

          >

            <Users size={20} />

            Study Progress

          </button>

        </nav>

        <button

          type="button"

          className="student-logout"

          onClick={onLogout}

        >

          <LogOut size={20} />

          Sign out

        </button>

      </aside>


      {/* MAIN DASHBOARD */}

      <main className="student-main">


        {/* TOP HEADER */}

        <header className="student-topbar">

          <div>

            <span className="muted">

              Parent Dashboard

            </span>

            <h2>

              Welcome, {user?.name || "Parent"}

            </h2>

          </div>

          <div className="student-avatar">

            {(user?.name || "P")
              .charAt(0)
              .toUpperCase()}

          </div>

        </header>


        {/* WELCOME BANNER */}

        <section className="student-hero">

          <div>

            <h2>

              Learning Progress

            </h2>

            <p>

              View shared study-session statistics
              and support the student's learning journey.

            </p>

          </div>

          <GraduationCap size={70} />

        </section>


        {/* CONNECT STUDENT */}

        <section className="student-card">

          <h3>

            <Link2 size={20} />

            Connect a student

          </h3>

          <p className="muted">

            Enter the invitation code generated
            from the student's sharing settings.

          </p>

          <form

            className="task-entry"

            onSubmit={connectStudent}

          >

            <input

              value={code}

              onChange={event =>
                setCode(event.target.value)
              }

              placeholder="Student invitation code"

              aria-label="Student invitation code"

              autoComplete="off"

              disabled={busy}

              required

            />

            <button

              type="submit"

              className="focus-primary"

              disabled={busy || !code.trim()}

            >

              {busy
                ? "Connecting..."
                : "Connect"}

            </button>

          </form>

          {message && (

            <p

              className="focus-message"

              role="status"

            >

              {message}

            </p>

          )}

        </section>


        {/* ERROR MESSAGE */}

        {error && (

          <div

            className="focus-error"

            role="alert"

          >

            {error}

          </div>

        )}


        {/* CONNECTED STUDENTS */}

        <section className="student-card sharing-card">

          <h3>

            <Users size={20} />

            Connected Students

          </h3>

          <div

            style={{

              display: "flex",

              alignItems: "center",

              flexWrap: "wrap",

              gap: "12px"

            }}

          >

            <button

              type="button"

              className="focus-secondary"

              onClick={loadStudents}

              disabled={refreshing}

            >

              <RefreshCw size={17} />

              {refreshing
                ? "Refreshing..."
                : "Refresh connections"}

            </button>

            {!loadingStudents &&
              students.length > 0 && (

              <select

                className="student-select"

                value={selected}

                aria-label="Select connected student"

                onChange={event => {

                  setSelected(
                    event.target.value
                  );

                  setMessage("");

                }}

              >

                {students.map(student => (

                  <option

                    key={student.id}

                    value={String(student.id)}

                  >

                    {student.name}

                  </option>

                ))}

              </select>

            )}

          </div>


          {/* LOADING STATE */}

          {loadingStudents && (

            <p className="muted">

              Loading connected students...

            </p>

          )}


          {/* EMPTY STATE */}

          {!loadingStudents &&
            students.length === 0 && (

            <div

              style={{

                textAlign: "center",

                padding: "30px 15px"

              }}

            >

              <Users

                size={42}

                color="#9276ce"

              />

              <h3>

                No connected students

              </h3>

              <p className="muted">

                Connect using an invitation code
                voluntarily generated by the student.

              </p>

            </div>

          )}

        </section>


        {/* SELECTED STUDENT */}

        {!loadingStudents && selectedStudent && (

          <section

            className="student-card"

            style={{

              background: "#e5f2e9",

              border: "1px solid #d5e8db"

            }}

          >

            <div

              style={{

                display: "flex",

                alignItems: "center",

                gap: "15px"

              }}

            >

              <ShieldCheck

                size={32}

                color="#527661"

              />

              <div>

                <h3

                  style={{

                    color: "#527661",

                    margin: "0 0 6px"

                  }}

                >

                  {selectedStudent.name}

                </h3>

                <p

                  style={{

                    color: "#527661",

                    margin: 0,

                    fontSize: "13px"

                  }}

                >

                  Study progress sharing is enabled.

                </p>

              </div>

            </div>

          </section>

        )}


        {/* ==================================
            STUDY PROGRESS

            Only one report component.
            No duplicate study progress.
        ================================== */}

        {!loadingStudents && selectedStudent && (

          <ParentReports

            key={`${token}-${selected}`}

            token={token}

            studentId={selected}

          />

        )}


        {/* SHARING INFORMATION */}

        <section

          className="student-card"

          style={{

            background: "#f2ecf8"

          }}

        >

          <h3>

            <ShieldCheck size={22} />

            Shared Progress

          </h3>

          <p className="muted">

            Reports contain authorized completed
            study-session statistics.

            Students can manage or revoke
            sharing from their account settings.

          </p>

          <p className="muted">

            Personal camera monitoring records remain
            in the student's private dashboard.

          </p>

        </section>

      </main>

    </div>

  );

}
