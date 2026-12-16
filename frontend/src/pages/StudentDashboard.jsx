
import { useState, useEffect } from "react";

import FocusHistory from "../components/FocusHistory.jsx";
import AICompanion from "../components/AICompanion.jsx";
import ReadingRoom from "../components/ReadingRoom.jsx";
import RelaxZone from "../components/RelaxZone.jsx";
import ParentSharing from "../components/ParentSharing.jsx";
import StudyJourney from "../components/StudyJourney.jsx";
import LearningAnalytics from "../components/LearningAnalytics";
import StudyAnalytics from "../components/StudyAnalytics.jsx";

import Pomodoro, {
  usePomodoro
} from "../components/Pomodoro.jsx";

import LiveMonitor from "../components/LiveMonitor.jsx";
import WebsiteActivity from "../components/WebsiteActivity.jsx";

import { apiRequest } from "../services/api";

import {
  LayoutDashboard,
  ListTodo,
  Timer,
  Map,
  Camera,
  Globe,
  Bot,
  BookOpen,
  Headphones,
  ChartNoAxesColumn,
  Settings,
  GraduationCap,
  LogOut,
  Sparkles,
  Clock,
  Flame,
  CheckCircle2,
  Plus,
  Trash2
} from "lucide-react";

import "../Focus.css";


// ==========================================
// SIDEBAR NAVIGATION
// ==========================================

const navigation = [

  ["Overview", LayoutDashboard],

  ["My Tasks", ListTodo],

  ["Focus Timer", Timer],

  ["Study Journey", Map],

  ["Live Monitor", Camera],

  ["Website Activity", Globe],

  ["AI Companion", Bot],

  ["Reading Room", BookOpen],

  ["Relax Zone", Headphones],

  ["Analytics", ChartNoAxesColumn],

  ["Settings", Settings]

];


// ==========================================
// STUDENT DASHBOARD
// ==========================================

export default function StudentDashboard({
  user,
  token,
  onLogout
}) {

  // ========================================
  // DASHBOARD STATE
  // ========================================

  const [page, setPage] =
    useState("Overview");

  const [tasks, setTasks] =
    useState([]);

  const [taskInput, setTaskInput] =
    useState("");

  const [taskError, setTaskError] =
    useState("");

  const [tasksLoading, setTasksLoading] =
    useState(true);

  const [taskBusy, setTaskBusy] =
    useState(false);


  // ========================================
  // STUDY STATISTICS
  // ========================================

  const [stats, setStats] = useState({

    today_seconds: 0,

    total_sessions: 0,

    weekly_minutes: 0,

    streak: 0,

    weekly_data: []

  });

  const [game, setGame] =
    useState(null);

  const [gameError, setGameError] =
    useState("");

  const [statsError, setStatsError] =
    useState("");


  // Safe display name.

  const studentName =
    user?.name || "Student";


  // ========================================
  // LOAD STUDY STATISTICS
  // ========================================

  async function loadStats() {

    try {

      const data = await apiRequest(

        "/study/stats",

        "GET",

        null,

        token

      );

      setStats(data);

      setStatsError("");

    } catch (err) {

      setStatsError(err.message);

    }

  }


  useEffect(() => {

    if (token) {

      loadStats();

    }

  }, [token]);


  // ========================================
  // POMODORO TIMER
  // ========================================

  const pomodoro = usePomodoro(

    token,

    loadStats

  );


  // ========================================
  // LOAD STUDENT TASKS
  // ========================================

  useEffect(() => {

    let active = true;

    async function loadTasks() {

      try {

        const data = await apiRequest(

          "/tasks",

          "GET",

          null,

          token

        );

        if (active) {

          setTasks(

            data.map(task => ({

              ...task,

              done: task.completed

            }))

          );

        }

      } catch (err) {

        if (active) {

          setTaskError(err.message);

        }

      } finally {

        if (active) {

          setTasksLoading(false);

        }

      }

    }

    if (token) {

      loadTasks();

    }

    return () => {

      active = false;

    };

  }, [token]);


  // ========================================
  // COMPLETED TASK COUNT
  // ========================================

  const completed = tasks.filter(

    task => task.done

  ).length;


  // ========================================
  // LOAD STUDY JOURNEY
  // ========================================

  useEffect(() => {

    let active = true;

    async function loadGame() {

      try {

        const data = await apiRequest(

          "/student/gamification",

          "GET",

          null,

          token

        );

        if (active) {

          setGame(data);

          setGameError("");

        }

      } catch (err) {

        if (active) {

          setGameError(err.message);

        }

      }

    }

    if (token) {

      loadGame();

    }

    return () => {

      active = false;

    };

  }, [

    token,

    completed,

    stats.total_sessions

  ]);


  // ========================================
  // ADD TASK
  // ========================================

  async function addTask(e) {

    e.preventDefault();

    if (

      !taskInput.trim() ||

      taskBusy ||

      tasksLoading

    ) {

      return;

    }

    setTaskBusy(true);

    setTaskError("");

    try {

      const task = await apiRequest(

        "/tasks",

        "POST",

        {
          title: taskInput.trim()
        },

        token

      );

      setTasks(previous => [

        {

          ...task,

          done: task.completed

        },

        ...previous

      ]);

      setTaskInput("");

    } catch (err) {

      setTaskError(err.message);

    } finally {

      setTaskBusy(false);

    }

  }


  // ========================================
  // UPDATE TASK
  // ========================================

  async function toggleTask(id) {

    const task = tasks.find(

      item => item.id === id

    );

    if (!task || taskBusy) {

      return;

    }

    setTaskBusy(true);

    setTaskError("");

    try {

      const updated = await apiRequest(

        `/tasks/${id}`,

        "PATCH",

        {

          completed: !task.done

        },

        token

      );

      setTasks(previous =>

        previous.map(item =>

          item.id === id

            ? {

                ...updated,

                done: updated.completed

              }

            : item

        )

      );

    } catch (err) {

      setTaskError(err.message);

    } finally {

      setTaskBusy(false);

    }

  }


  // ========================================
  // DELETE TASK
  // ========================================

  async function deleteTask(id) {

    if (taskBusy) return;

    setTaskBusy(true);

    setTaskError("");

    try {

      await apiRequest(

        `/tasks/${id}`,

        "DELETE",

        null,

        token

      );

      setTasks(previous =>

        previous.filter(

          task => task.id !== id

        )

      );

    } catch (err) {

      setTaskError(err.message);

    } finally {

      setTaskBusy(false);

    }

  }


  // ========================================
  // POMODORO CARD
  // ========================================

  const timerCard = (

    <Pomodoro timer={pomodoro} />

  );


  // ========================================
  // TASK CARD
  // ========================================

  const taskCard = (

    <section className="student-card">

      <h3>

        <ListTodo size={20} />

        Today's little goals

      </h3>


      <form

        className="task-entry"

        onSubmit={addTask}

      >

        <input

          placeholder="Add a new study goal..."

          value={taskInput}

          onChange={e =>
            setTaskInput(e.target.value)
          }

          maxLength={200}

        />


        <button

          type="submit"

          className="focus-primary"

          aria-label="Add task"

          disabled={taskBusy || tasksLoading}

        >

          <Plus size={20} />

        </button>

      </form>


      <div className="task-list">


        {taskError && (

          <div className="focus-error">

            {taskError}

          </div>

        )}


        {tasksLoading && (

          <p className="muted">

            Loading your study goals...

          </p>

        )}


        {!tasksLoading &&

          !taskError &&

          tasks.length === 0 && (

            <p className="muted">

              Your list is empty.

              Start with one small goal!

            </p>

        )}


        {tasks.map(task => (

          <div

            className="focus-task"

            key={task.id}

          >

            <input

              type="checkbox"

              checked={task.done}

              onChange={() =>
                toggleTask(task.id)
              }

              disabled={taskBusy}

              aria-label={`Complete ${task.title}`}

            />


            <span

              className={
                task.done ? "task-done" : ""
              }

            >

              {task.title}

            </span>


            <button

              type="button"

              aria-label={`Delete ${task.title}`}

              onClick={() =>
                deleteTask(task.id)
              }

              disabled={taskBusy}

            >

              <Trash2 size={17} />

            </button>

          </div>

        ))}

      </div>


      <p className="muted">

        {completed} of {tasks.length} completed

      </p>

    </section>

  );


  // ========================================
  // STUDY JOURNEY CARD
  // ========================================

  const journeyCard = (

    <>

      {gameError && (

        <div className="focus-error">

          {gameError}

        </div>

      )}

      <StudyJourney game={game} />

    </>

  );


  // ========================================
  // DASHBOARD USER INTERFACE
  // ========================================

  return (

    <div className="student-shell">


      {/* ==================================
          SIDEBAR
      ================================== */}

      <aside className="student-sidebar">


        <div className="focus-brand">

          <GraduationCap size={30} />

          focus.

        </div>


        <p className="sidebar-caption">

          YOUR STUDY SPACE

        </p>


        <nav>

          {navigation.map(([label, Icon]) => (

            <button

              type="button"

              key={label}

              className={
                page === label
                  ? "nav-selected"
                  : ""
              }

              onClick={() =>
                setPage(label)
              }

            >

              <Icon size={19} />

              {label}

            </button>

          ))}

        </nav>


        <button

          type="button"

          className="student-logout"

          onClick={onLogout}

        >

          <LogOut size={19} />

          Sign out

        </button>

      </aside>


      {/* ==================================
          MAIN DASHBOARD
      ================================== */}

      <main className="student-main">


        {/* TOP BAR */}

        <header className="student-topbar">

          <div>

            <span className="muted">

              Your personal study space

            </span>

            <h2>{page}</h2>

          </div>


          <div className="student-avatar">

            {studentName.charAt(0).toUpperCase()}

          </div>

        </header>


        {/* ==================================
            OVERVIEW
        ================================== */}

        {page === "Overview" && (

          <>

            <div className="student-greeting">

              <h1>

                Hello, {studentName.split(" ")[0]}! ☀️

              </h1>

              <p className="muted">

                Ready to make today meaningful?

              </p>

            </div>


            <section className="student-hero">

              <div>

                <span className="art-label">

                  <Sparkles size={16} />

                  DAILY REMINDER

                </span>

                <h2>

                  Progress, not perfection.

                </h2>

                <p>

                  Every little step is worth celebrating.

                </p>

              </div>


              <div className="hero-book">

                <BookOpen

                  size={95}

                  strokeWidth={1}

                />

              </div>

            </section>


            {statsError && (

              <div className="focus-error">

                {statsError}

              </div>

            )}


            <div className="student-stats">


              <div className="stat-tile">

                <Clock size={24} />

                <p>Focus time</p>

                <strong>

                  {Math.floor(
                    stats.today_seconds / 60
                  )} min

                </strong>

              </div>


              <div className="stat-tile">

                <CheckCircle2 size={24} />

                <p>Tasks completed</p>

                <strong>

                  {completed}/{tasks.length}

                </strong>

              </div>


              <div className="stat-tile">

                <Flame size={24} />

                <p>Study streak</p>

                <strong>

                  {stats.streak} days

                </strong>

              </div>

            </div>


            <div className="student-tools-grid">

              {timerCard}

              {taskCard}

            </div>

          </>

        )}


        {/* ==================================
            MY TASKS
        ================================== */}

        {page === "My Tasks" && taskCard}


        {/* ==================================
            FOCUS TIMER
        ================================== */}

        {page === "Focus Timer" && timerCard}


        {/* ==================================
            STUDY JOURNEY
        ================================== */}

        {page === "Study Journey" && journeyCard}


        {/* ==================================
            LIVE MONITOR
        ================================== */}

        <LiveMonitor

          token={token}

          visible={page === "Live Monitor"}

          onOpen={() =>
            setPage("Live Monitor")
          }

        />


        {/* ==================================
            WEBSITE ACTIVITY
        ================================== */}

        {page === "Website Activity" && (

          <WebsiteActivity

            token={token}

          />

        )}


        {/* ==================================
            AI COMPANION
        ================================== */}

        {page === "AI Companion" && (

          <AICompanion token={token} />

        )}


        {/* ==================================
            READING ROOM
        ================================== */}

        {page === "Reading Room" && (

          <ReadingRoom token={token} />

        )}


        {/* ==================================
            RELAX ZONE
        ================================== */}

        {page === "Relax Zone" && (

          <RelaxZone user={user} />

        )}


        {/* ==================================
            ANALYTICS
        ================================== */}

        {page === "Analytics" && (

          <>

            <StudyAnalytics

              stats={stats}

              token={token}

            />


            <LearningAnalytics

              token={token}

            />


            <FocusHistory

              token={token}

            />

          </>

        )}


        {/* ==================================
            SETTINGS
        ================================== */}

        {page === "Settings" && (

          <>

            <section className="student-card">

              <h3>My Profile</h3>

              <p>

                Name: {studentName}

              </p>

              <p>

                Email: {user?.email || "—"}

              </p>

              <p>Account: Student</p>

            </section>


            <ParentSharing token={token} />

          </>

        )}


        {/* ==================================
            FALLBACK FOR FUTURE PAGES
        ================================== */}

        {!navigation.some(

          ([label]) => label === page

        ) && (

          <section className="student-card coming-soon">

            <Sparkles size={40} />

            <h2>{page}</h2>

            <p>

              This feature will be connected

              in an upcoming phase.

            </p>

          </section>

        )}

      </main>

    </div>

  );

}
