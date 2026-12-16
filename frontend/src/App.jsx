import ConnectedParentDashboard from "./pages/ConnectedParentDashboard.jsx";
import { useState, useEffect } from "react";

import AuthPage from "./pages/AuthPage.jsx";
import StudentDashboard from "./pages/StudentDashboard.jsx";
import ParentDashboard from "./pages/ParentDashboard.jsx";
import { apiRequest } from "./services/api";

import "./App.css";
import "./Focus.css";

function App() {

  const [session, setSession] = useState(null);

  function handleLogin(data) {
    setSession(data);
  }

  function handleLogout() {
    setSession(null);
  }

  useEffect(() => {
    if (!session) return;

    const token = session.access_token;

    const interval = setInterval(async () => {
      try {
        await apiRequest(
          "/auth/me", "GET", null, token
        );
      } catch {
        setSession(current =>
          current?.access_token === token ? null : current
        );
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [session]);

  if (!session) {
    return <AuthPage onLogin={handleLogin} />;
  }

  if (session.user.role === "student") {
    return (
      <StudentDashboard
        user={session.user}
        token={session.access_token}
        onLogout={handleLogout}
      />
    );
  }

  if (session.user.role === "parent") {
  return (
    <ConnectedParentDashboard
      user={session.user}
      token={session.access_token}
      onLogout={handleLogout}
    />
  );
}

  return <AuthPage onLogin={handleLogin} />;
}

export default App;
