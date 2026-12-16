import { useState } from "react";
import {
  GraduationCap,
  Users,
  BookOpen,
  Sparkles,
  Eye,
  EyeOff,
  ArrowRight,
  Leaf
} from "lucide-react";

import { apiRequest } from "../services/api";
import "../Focus.css";

export default function AuthPage({ onLogin }) {
  const [role, setRole] = useState("student");
  const [register, setRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (register) {
        await apiRequest("/auth/register", "POST", {
          name,
          email,
          password,
          role
        });

        setRegister(false);
        setPassword("");
        setMessage("Account created! You can now sign in.");
      } else {
        const data = await apiRequest(
          "/auth/login",
          "POST",
          { email, password, role }
        );

        onLogin(data);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="focus-auth">

      <section className="auth-art">

        <div className="focus-brand">
          <GraduationCap size={32} />
          <span>focus.</span>
        </div>

        <div className="auth-art-content">

          <div className="art-label">
            <Sparkles size={16} />
            YOUR PERSONAL STUDY SPACE
          </div>

          <h1>
            Little steps.
            <br />
            Big dreams.
          </h1>

          <p>
            A peaceful space to learn, grow,
            and become more confident every day.
          </p>

          <div className="study-illustration">

            <div className="floating-icon float-one">
              <Sparkles size={30} />
            </div>

            <div className="book-art">
              <BookOpen size={110} strokeWidth={1} />
            </div>

            <div className="floating-icon float-two">
              <Leaf size={32} />
            </div>

          </div>

          <div className="auth-quote">
            “Small steps today create new possibilities tomorrow.”
          </div>

        </div>

        <span className="auth-footer">
          AI Study Focus · Learn at your own pace
        </span>

      </section>

      <section className="auth-form-section">

        <div className="auth-form-container">

          <div className="auth-welcome-icon">
            <GraduationCap size={30} />
          </div>

          <h2>
            {register ? "Begin your journey" : "Welcome back!"}
          </h2>

          <p className="muted">
            {register
              ? "Create your personal study account."
              : "Sign in to your study space."}
          </p>

          <div className="role-selector">

            <button
              type="button"
              className={role === "student" ? "selected" : ""}
              onClick={() => {
                setRole("student");
                setError("");
              }}
            >
              <GraduationCap size={20} />
              Student
            </button>

            <button
              type="button"
              className={role === "parent" ? "selected" : ""}
              onClick={() => {
                setRole("parent");
                setError("");
              }}
            >
              <Users size={20} />
              Parent
            </button>

          </div>

          <form onSubmit={handleSubmit}>

            {register && (
              <div className="focus-field">
                <label htmlFor="name">Full name</label>

                <input
                  id="name"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                />
              </div>
            )}

            <div className="focus-field">

              <label htmlFor="email">Email address</label>

              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />

            </div>

            <div className="focus-field">

              <label htmlFor="password">Password</label>

              <div className="password-wrapper">

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={register ? 8 : undefined}
                  maxLength={128}
                  autoComplete={
                    register ? "new-password" : "current-password"
                  }
                />

                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />}
                </button>

              </div>

            </div>

            {error && <div className="focus-error">{error}</div>}

            {message && (
              <div className="focus-message">{message}</div>
            )}

            <button
              className="focus-primary auth-submit"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : register
                  ? "Create account"
                  : "Sign in"}

              <ArrowRight size={18} />
            </button>

          </form>

          <div className="auth-switch">

            {register
              ? "Already have an account?"
              : "New to Focus?"}

            <button
              onClick={() => {
                setRegister(!register);
                setError("");
                setMessage("");
              }}
            >
              {register ? "Sign in" : "Create an account"}
            </button>

          </div>

        </div>

      </section>

    </div>
  );
}