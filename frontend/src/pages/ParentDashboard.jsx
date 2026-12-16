
import { useState } from 'react';
import '../App.css';

// Historical distraction sample data
const distractionHistory = [
  {
    id: 1,
    date: "2026-11-17",
    time: "10:15 AM",
    type: "Phone detected",
    duration: "4 min",
    durationMinutes: 4,
  },
  {
    id: 2,
    date: "2026-11-17",
    time: "02:30 PM",
    type: "Eyes closed",
    duration: "3 min",
    durationMinutes: 3,
  },
  {
    id: 3,
    date: "2026-11-18",
    time: "11:20 AM",
    type: "Phone detected",
    duration: "5 min",
    durationMinutes: 5,
  },
  {
    id: 4,
    date: "2026-11-18",
    time: "03:15 PM",
    type: "Eyes closed",
    duration: "2 min",
    durationMinutes: 2,
  },
  {
    id: 5,
    date: "2026-11-19",
    time: "09:45 AM",
    type: "Phone detected",
    duration: "6 min",
    durationMinutes: 6,
  },
  {
    id: 6,
    date: "2026-11-19",
    time: "01:30 PM",
    type: "Eyes closed",
    duration: "4 min",
    durationMinutes: 4,
  },
];

function ParentDashboard() {

  // Navigation state
  const [activePage, setActivePage] = useState("Overview");

  // Study History filter states
  const [filterType, setFilterType] = useState("date");
  const [selectedDate, setSelectedDate] = useState("2026-11-19");
  const [selectedMonth, setSelectedMonth] = useState("2026-11");
  const [startDate, setStartDate] = useState("2026-11-01");
  const [endDate, setEndDate] = useState("2026-11-19");

  // Distraction History filter states
  const [distractionFilterType, setDistractionFilterType] = useState("date");
  const [distractionSelectedDate, setDistractionSelectedDate] = useState("2026-11-19");
  const [distractionSelectedMonth, setDistractionSelectedMonth] = useState("2026-11");
  const [distractionStartDate, setDistractionStartDate] = useState("2026-11-01");
  const [distractionEndDate, setDistractionEndDate] = useState("2026-11-19");

  // Parent profile information
const [parentName, setParentName] = useState("Manjunath Gowda");
const [parentPhone, setParentPhone] = useState("9876543210");

// Linked student information (read-only)
const [studentName] = useState("Srujan Gowda");
const [studentPhone] = useState("9876501234");

// Profile editing
const [isEditingProfile, setIsEditingProfile] = useState(false);

// Notification preferences
const [studyNotifications, setStudyNotifications] = useState(true);
const [distractionNotifications, setDistractionNotifications] = useState(true);

// Save confirmation
const [settingsSaved, setSettingsSaved] = useState(false);

  // Today's study sessions
  const sessions = [
    {
      id: 1,
      startTime: "09:00 AM",
      endTime: "10:00 AM",
      duration: "1 hour"
    },
    {
      id: 2,
      startTime: "11:00 AM",
      endTime: "11:45 AM",
      duration: "45 minutes"
    },
    {
      id: 3,
      startTime: "02:00 PM",
      endTime: "03:30 PM",
      duration: "1 hour 30 minutes"
    },
    {
      id: 4,
      startTime: "04:00 PM",
      endTime: "05:10 PM",
      duration: "1 hour 10 minutes"
    },
    {
      id: 5,
      startTime: "06:00 PM",
      endTime: "06:20 PM",
      duration: "20 minutes"
    }
  ];

  // Today's possible distractions
  const distractions = [
    {
      id: 1,
      time: "09:35 AM",
      duration: "5 minutes",
      type: "Phone detected"
    },
    {
      id: 2,
      time: "11:20 AM",
      duration: "8 minutes",
      type: "Possible phone usage"
    },
    {
      id: 3,
      time: "03:15 PM",
      duration: "5 minutes",
      type: "Eyes closed detected"
    }
  ];

  // Historical study session records
  const historySessions = [
    {
      id: 1,
      date: "2026-11-12",
      startTime: "09:00 AM",
      endTime: "10:00 AM",
      duration: "1 hour",
      minutes: 60
    },
    {
      id: 2,
      date: "2026-11-12",
      startTime: "02:00 PM",
      endTime: "03:30 PM",
      duration: "1 hour 30 minutes",
      minutes: 90
    },
    {
      id: 3,
      date: "2026-11-13",
      startTime: "10:00 AM",
      endTime: "11:15 AM",
      duration: "1 hour 15 minutes",
      minutes: 75
    },
    {
      id: 4,
      date: "2026-11-14",
      startTime: "09:30 AM",
      endTime: "11:00 AM",
      duration: "1 hour 30 minutes",
      minutes: 90
    },
    {
      id: 5,
      date: "2026-11-15",
      startTime: "02:00 PM",
      endTime: "04:00 PM",
      duration: "2 hours",
      minutes: 120
    },
    {
      id: 6,
      date: "2026-11-16",
      startTime: "09:00 AM",
      endTime: "10:30 AM",
      duration: "1 hour 30 minutes",
      minutes: 90
    },
    {
      id: 7,
      date: "2026-11-17",
      startTime: "11:00 AM",
      endTime: "12:00 PM",
      duration: "1 hour",
      minutes: 60
    },
    {
      id: 8,
      date: "2026-11-18",
      startTime: "03:00 PM",
      endTime: "05:00 PM",
      duration: "2 hours",
      minutes: 120
    },
    {
      id: 9,
      date: "2026-11-19",
      startTime: "09:00 AM",
      endTime: "10:00 AM",
      duration: "1 hour",
      minutes: 60
    }
  ];

  // Filter historical study sessions
  const filteredSessions = historySessions.filter((session) => {

    if (filterType === "date") {
      return session.date === selectedDate;
    }

    if (filterType === "month") {
      return session.date.startsWith(selectedMonth);
    }

    if (filterType === "range") {
      return (
        session.date >= startDate &&
        session.date <= endDate
      );
    }

    return false;
  });

  // Calculate historical study duration
  const historyTotalMinutes = filteredSessions.reduce(
    (total, session) => total + session.minutes,
    0
  );

  const historyHours = Math.floor(historyTotalMinutes / 60);
  const historyMinutes = historyTotalMinutes % 60;

  // Filter historical distraction records
  const filteredDistractions = distractionHistory.filter((event) => {

    if (distractionFilterType === "date") {
      return event.date === distractionSelectedDate;
    }

    if (distractionFilterType === "month") {
      return event.date.startsWith(distractionSelectedMonth);
    }

    if (distractionFilterType === "range") {
      return (
        event.date >= distractionStartDate &&
        event.date <= distractionEndDate
      );
    }

    return false;
  });

  // Calculate distraction statistics
  const totalDistractionEvents = filteredDistractions.length;

  const totalDistractionMinutes = filteredDistractions.reduce(
    (total, event) => total + event.durationMinutes,
    0
  );

  const distractionHours = Math.floor(totalDistractionMinutes / 60);

  const remainingDistractionMinutes = totalDistractionMinutes % 60;

  // Rolling seven-day study data (sample values)
  const sampleHours = [3.5, 4, 2.5, 5, 4.5, 3, 4];

  const today = new Date();

  const weeklyData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);

    date.setDate(today.getDate() - (6 - index));

    return {
      day: date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric"
      }),
      hours: sampleHours[index]
    };
  });

  // Weekly calculations
  const weeklyTotal = weeklyData.reduce(
    (total, day) => total + day.hours,
    0
  );

const dailyAverage = weeklyTotal / weeklyData.length;

const highestStudyDay = weeklyData.reduce((highest, day) => {
  return day.hours > highest.hours ? day : highest;
}, weeklyData[0]);

const lowestStudyDay = weeklyData.reduce((lowest, day) => {
  return day.hours < lowest.hours ? day : lowest;
}, weeklyData[0]);

const maxWeeklyHours = Math.max(
  ...weeklyData.map(day => day.hours)
);

  return (
    <div className="app">

      {/* Sidebar */}
      <aside className="sidebar">

        <h2>AI Study Focus</h2>

        <nav>
          <ul>
            {[
              "Overview",
              "Study History",
              "Weekly Progress",
              "Distraction History",
              "Account Settings"
            ].map((page) => (
              <li
                key={page}
                className={activePage === page ? "active" : ""}
                onClick={() => setActivePage(page)}
              >
                {page}
              </li>
            ))}
          </ul>
        </nav>

      </aside>

      {/* Main Content */}
      <main className="main-content">

        {/* Top Navigation */}
        <header className="topbar">
          <h3>Parent Portal</h3>
          <span>Welcome, Parent</span>
        </header>

        {/* OVERVIEW PAGE */}
        {activePage === "Overview" && (
          <>

            <h1>Good Evening, Parent 👋</h1>
            <p>Here is your child's study activity for today.</p>

            {/* Today's Summary Cards */}
            <section className="summary-cards">

              <div className="card">
                <h3>Total Study Time</h3>
                <h2>4h 25m</h2>
                <p>Total time studied today</p>
              </div>

              <div className="card">
                <h3>Study Sessions</h3>
                <h2>5</h2>
                <p>Sessions completed today</p>
              </div>

              <div className="card">
                <h3>Possible Distractions</h3>
                <h2>3</h2>
                <p>Possible distraction events today</p>
              </div>

              <div className="card">
                <h3>Distraction Duration</h3>
                <h2>18 min</h2>
                <p>Total possible distraction time today</p>
              </div>

            </section>

            {/* Today's Study Timeline */}
            <section className="sessions-section">

              <h2>Today's Study Timeline</h2>

              <p className="timeline-description">
                A summary of when your child studied today.
              </p>

              <div className="timeline-list">

                {sessions.map((session) => (
                  <div className="timeline-item" key={session.id}>

                    <div className="timeline-dot"></div>

                    <div className="timeline-details">

                      <h3>
                        {session.startTime} - {session.endTime}
                      </h3>

                      <p>Study duration: {session.duration}</p>

                    </div>

                  </div>
                ))}

              </div>

            </section>

            {/* Today's Distraction History */}
            <section className="sessions-section">

              <h2>Today's Distraction History</h2>

              <p className="timeline-description">
                Possible distraction signals detected during study sessions.
              </p>

              <div className="distraction-list">

                {distractions.map((event) => (
                  <div className="distraction-item" key={event.id}>

                    <div className="distraction-icon">!</div>

                    <div className="distraction-details">

                      <h3>{event.type}</h3>

                      <p>
                        {event.time} · Duration: {event.duration}
                      </p>

                    </div>

                  </div>
                ))}

              </div>

            </section>

            {/* Weekly Study Progress */}
            <section className="weekly-section">

              <div className="weekly-heading">

                <div>
                  <h2>Weekly Study Progress</h2>
                  <p>Study activity throughout the last seven days</p>
                </div>

              </div>

              <div className="weekly-summary">

                <div>
                  <h3>{weeklyTotal} hrs</h3>
                  <p>Total this week</p>
                </div>

                <div>
                  <h3>{dailyAverage.toFixed(1)} hrs</h3>
                  <p>Daily average</p>
                </div>

              </div>

              <div className="weekly-chart">

                <div className="chart-bars">

                  {weeklyData.map((day) => (
                    <div className="chart-column" key={day.day}>

                      <span className="chart-value">
                        {day.hours}h
                      </span>

                      <div className="chart-bar-wrapper">

                        <div
                          className="chart-bar"
                          style={{
                            height: `${(day.hours / 6) * 100}%`
                          }}
                        ></div>

                      </div>

                      <span className="chart-day">
                        {day.day}
                      </span>

                    </div>
                  ))}

                </div>

              </div>

            </section>

          </>
        )}

        {/* STUDY HISTORY PAGE */}
        {activePage === "Study History" && (
          <>

            <h1>Study History</h1>

            <p>Explore your child's previous study activity.</p>

            {/* History Filters */}
            <section className="history-section">

              <h2>Filter Study Records</h2>

              <div className="filter-options">

                <button onClick={() => setFilterType("date")}>
                  Particular Date
                </button>

                <button onClick={() => setFilterType("month")}>
                  Monthly
                </button>

                <button onClick={() => setFilterType("range")}>
                  Custom Range
                </button>

              </div>

              {/* Particular Date Filter */}
              {filterType === "date" && (
                <div className="filter-control">

                  <label>Select Date</label>

                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                  />

                </div>
              )}

              {/* Monthly Filter */}
              {filterType === "month" && (
                <div className="filter-control">

                  <label>Select Month</label>

                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                  />

                </div>
              )}

              {/* Custom Date Range */}
              {filterType === "range" && (
                <div className="date-range">

                  <div className="filter-control">

                    <label>Start Date</label>

                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />

                  </div>

                  <div className="filter-control">

                    <label>End Date</label>

                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />

                  </div>

                </div>
              )}

            </section>

            {/* Historical Study Summary */}
            <section className="sessions-section">

              <h2>Historical Study Summary</h2>

              <div className="history-total">

                <h3>
                  {historyHours}h {historyMinutes}m
                </h3>

                <p>Total study duration for selected period</p>

                <p>
                  {filteredSessions.length} study sessions recorded
                </p>

              </div>

              <h2>Study Session Records</h2>

              {filteredSessions.length > 0 ? (

                <div className="history-record-list">

                  {filteredSessions.map((session) => (
                    <div className="history-record" key={session.id}>

                      <div>
                        <h3>{session.date}</h3>

                        <p>
                          {session.startTime} - {session.endTime}
                        </p>
                      </div>

                      <span>{session.duration}</span>

                    </div>
                  ))}

                </div>

              ) : (

                <p className="no-records">
                  No study records found for this selected period.
                </p>

              )}

            </section>

          </>
        )}

       {activePage === "Weekly Progress" && (
  <div className="weekly-page">

    <h1>Weekly Progress</h1>
    <p>Explore study activity over the last seven days.</p>

    <div className="weekly-summary">

      <div className="weekly-card">
        <h3>Total Study Time</h3>
        <h2>{weeklyTotal.toFixed(1)} hrs</h2>
        <p>Last 7 days</p>
      </div>

      <div className="weekly-card">
        <h3>Daily Average</h3>
        <h2>{dailyAverage.toFixed(1)} hrs</h2>
        <p>Average study time</p>
      </div>

      <div className="weekly-card">
        <h3>Best Study Day</h3>
        <h2>{highestStudyDay.hours} hrs</h2>
        <p>{highestStudyDay.day}</p>
      </div>

      <div className="weekly-card">
        <h3>Lowest Study Day</h3>
        <h2>{lowestStudyDay.hours} hrs</h2>
        <p>{lowestStudyDay.day}</p>
      </div>

    </div>

    <div className="weekly-chart-section">

      <h2>Study Activity – Last 7 Days</h2>
      <p>Daily study duration in hours</p>

      <div className="weekly-chart">

        {weeklyData.map((day, index) => (
          <div className="weekly-chart-item" key={index}>

            <span className="weekly-bar-value">
              {day.hours}h
            </span>

            <div className="weekly-bar-container">
              <div
                className="weekly-bar"
                style={{
                  height: `${(day.hours / maxWeeklyHours) * 100}%`
                }}
              ></div>
            </div>

            <span className="weekly-day-label">
              {day.day}
            </span>

          </div>
        ))}

      </div>

    </div>

  </div>
)}
        {/* DISTRACTION HISTORY PAGE */}
        {activePage === "Distraction History" && (
          <>

            <h1>Distraction History</h1>

            <p>
              Explore previous possible distraction events.
            </p>

            {/* Filter options */}
            <section className="history-section">

              <h2>Filter Distraction Records</h2>

              <div className="filter-options">

                <button
                  onClick={() => setDistractionFilterType("date")}
                >
                  Particular Date
                </button>

                <button
                  onClick={() => setDistractionFilterType("month")}
                >
                  Monthly
                </button>

                <button
                  onClick={() => setDistractionFilterType("range")}
                >
                  Custom Range
                </button>

              </div>

              {/* Particular Date Filter */}
              {distractionFilterType === "date" && (
                <div className="filter-control">

                  <label>Select Date</label>

                  <input
                    type="date"
                    value={distractionSelectedDate}
                    onChange={(e) =>
                      setDistractionSelectedDate(e.target.value)
                    }
                  />

                </div>
              )}

              {/* Monthly Filter */}
              {distractionFilterType === "month" && (
                <div className="filter-control">

                  <label>Select Month</label>

                  <input
                    type="month"
                    value={distractionSelectedMonth}
                    onChange={(e) =>
                      setDistractionSelectedMonth(e.target.value)
                    }
                  />

                </div>
              )}

              {/* Custom Date Range */}
              {distractionFilterType === "range" && (
                <div className="date-range">

                  <div className="filter-control">

                    <label>Start Date</label>

                    <input
                      type="date"
                      value={distractionStartDate}
                      onChange={(e) =>
                        setDistractionStartDate(e.target.value)
                      }
                    />

                  </div>

                  <div className="filter-control">

                    <label>End Date</label>

                    <input
                      type="date"
                      value={distractionEndDate}
                      onChange={(e) =>
                        setDistractionEndDate(e.target.value)
                      }
                    />

                  </div>

                </div>
              )}

            </section>

            {/* Distraction Summary Cards */}
            <section className="summary-cards">

              <div className="card">
                <h3>Total Possible Distractions</h3>
                <h2>{totalDistractionEvents}</h2>
                <p>Events during selected period</p>
              </div>

              <div className="card">
                <h3>Total Distraction Duration</h3>
                <h2>
                  {distractionHours}h {remainingDistractionMinutes}m
                </h2>
                <p>Possible distraction duration</p>
              </div>

            </section>

            {/* Historical Distraction Records */}
            <section className="sessions-section">

              <h2>Distraction Records</h2>

              <p className="timeline-description">
                Possible distraction signals detected during the selected period.
              </p>

              {filteredDistractions.length > 0 ? (

                <div className="history-record-list">

                  {filteredDistractions.map((event) => (
                    <div className="history-record" key={event.id}>

                      <div>

                        <h3>{event.type}</h3>

                        <p>
                          {event.date} · {event.time}
                        </p>

                      </div>

                      <span>{event.duration}</span>

                    </div>
                  ))}

                </div>

              ) : (

                <p className="no-records">
                  No possible distraction records found for this period.
                </p>

              )}

            </section>

            <p className="timeline-description">
              Note: These records represent possible distraction signals,
              not confirmed proof of distraction.
            </p>

          </>
        )}

        
{activePage === "Account Settings" && (
  <div className="account-settings">

    <h1>Account Settings</h1>
    <p>Manage your parent account and preferences.</p>

    {/* Parent Profile */}
    <div className="settings-card">

      <h2>Parent Profile</h2>

      <div className="settings-field">
        <label>Parent Name</label>

        <input
          type="text"
          value={parentName}
          disabled={!isEditingProfile}
          onChange={(e) => setParentName(e.target.value)}
        />
      </div>

      <div className="settings-field">
        <label>Mobile Number</label>

        <input
          type="tel"
          value={parentPhone}
          disabled={!isEditingProfile}
          onChange={(e) => setParentPhone(e.target.value)}
        />
      </div>

      {isEditingProfile ? (
        <button onClick={() => {
          setIsEditingProfile(false);
          setSettingsSaved(true);
        }}>
          Save Profile
        </button>
      ) : (
        <button onClick={() => {
          setIsEditingProfile(true);
          setSettingsSaved(false);
        }}>
          Edit Profile
        </button>
      )}

      {settingsSaved && (
        <p className="success-message">
          Profile changes saved successfully!
        </p>
      )}

    </div>

    {/* Linked Student */}
    <div className="settings-card">

      <h2>Linked Student</h2>

      <div className="settings-field">
        <label>Student Name</label>
        <input type="text" value={studentName} disabled />
      </div>

      <div className="settings-field">
        <label>Student Mobile Number</label>
        <input type="tel" value={studentPhone} disabled />
      </div>

      <p className="settings-note">
        Student information can only be viewed by the parent.
      </p>

    </div>

    {/* Notification Preferences */}
    <div className="settings-card">

      <h2>Notification Preferences</h2>

      <div className="notification-option">
        <div>
          <h3>Study Session Updates</h3>
          <p>Receive updates when a study session is completed.</p>
        </div>

        <input
          type="checkbox"
          checked={studyNotifications}
          onChange={(e) => {
            setStudyNotifications(e.target.checked);
            setSettingsSaved(false);
          }}
        />
      </div>

      <div className="notification-option">
        <div>
          <h3>Distraction Alerts</h3>
          <p>Receive alerts about possible distraction events.</p>
        </div>

        <input
          type="checkbox"
          checked={distractionNotifications}
          onChange={(e) => {
            setDistractionNotifications(e.target.checked);
            setSettingsSaved(false);
          }}
        />
      </div>

      <p className="settings-note">
        Notification preferences are currently stored locally.
      </p>

    </div>

    {/* Account Information */}
    <div className="settings-card">

      <h2>Account Information</h2>

      <p><strong>Account Type:</strong> Parent</p>
      <p><strong>Application:</strong> AI Study Focus Monitor</p>
      <p><strong>Version:</strong> 1.0.0</p>

      <button
        className="logout-button"
        onClick={() => alert("Logout functionality will be connected later.")}
      >
        Logout
      </button>

    </div>

  </div>
)}


      </main>

    </div>
  );
}

export default ParentDashboard;