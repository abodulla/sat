"use client";
import { Brand, Toast, buttonIcon } from "@/components/ui/StudioUI";
import type { AccountRole, ExamTrack } from "@/lib/roles";
import { ArrowRight, HardDrive, Sparkles } from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function AuthView({
  authMode,
  setAuthMode,
  signin,
  authInput,
  setAuthInput,
  authBusy,
  cloudEnabled,
  initLocal,
  toastMessage,
}: Pick<
  StudioViewProps,
  | "authMode"
  | "setAuthMode"
  | "signin"
  | "authInput"
  | "setAuthInput"
  | "authBusy"
  | "cloudEnabled"
  | "initLocal"
  | "toastMessage"
>) {
  return (
    <>
      <div className="auth-page">
        <section className="auth-showcase">
          <Brand />
          <div className="auth-hero">
            <div className="badge-new">✦ SAT · EST I · ACT — YOUR WAY</div>
            <h1>
              Your score,
              <br />
              <em>in progress.</em>
            </h1>
            <p>
              Choose the exam you are preparing for. Your lessons, practice,
              progress and study plan stay in their own workspace.
            </p>
            <div className="landing-benefits">
              <span>Smart analytics</span>
              <span>Practice questions</span>
              <span>Personalized plans</span>
            </div>
          </div>
          <div className="auth-preview">
            <div className="muted tiny">YOUR LEARNING DASHBOARD</div>
            <div className="preview-metrics">
              <div>
                <small>TARGET SCORE</small>
                <strong>1,500</strong>
              </div>
              <div>
                <small>YOUR MOMENTUM</small>
                <strong style={{ color: "var(--lime)" }}>↗ +90</strong>
              </div>
              <div>
                <small>STUDY FOCUS</small>
                <strong style={{ fontSize: 14 }}>Craft & Structure</strong>
              </div>
            </div>
            <div className="mini-bars">
              {[32, 46, 57, 70, 81, 95].map((h, i) => (
                <div key={i} style={{ height: `${h}%` }} />
              ))}
            </div>
            <p className="cloud-note">
              Illustrative data · Not an official SAT score prediction
            </p>
          </div>
          <div className="auth-footer">
            © {new Date().getFullYear()} SAT Studio · An independent learning
            project
          </div>
        </section>
        <section className="auth-form-side">
          <div className="auth-card">
            <div className="auth-icon">
              <Sparkles />
            </div>
            <h2>
              {authMode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p>
              {authMode === "login"
                ? "Pick up where your progress left off."
                : "Create your student account and choose your exam workspace."}
            </p>
            <div className="auth-mode">
              <button
                className={`muted-button ${authMode === "login" ? "selected" : ""}`}
                onClick={() => setAuthMode("login")}
              >
                Sign in
              </button>
              <button
                className={`muted-button ${authMode === "register" ? "selected" : ""}`}
                onClick={() => setAuthMode("register")}
              >
                Sign up
              </button>
            </div>
            <form onSubmit={signin}>
              {authMode === "register" && (
                <>
                  <div className="field">
                    <label htmlFor="auth-name">Your name</label>
                    <input
                      id="auth-name"
                      required
                      minLength={2}
                      maxLength={60}
                      value={authInput.name}
                      onChange={(e) =>
                        setAuthInput((a) => ({ ...a, name: e.target.value }))
                      }
                      placeholder="Your name"
                      autoComplete="name"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="auth-exam">I am joining as</label>
                    <select
                      id="auth-exam"
                      value={authInput.role === "instructor" ? "instructor" : authInput.preferredExam}
                      onChange={(e) => setAuthInput((a) => ({
                        ...a,
                        role: e.target.value === "instructor" ? "instructor" : "student",
                        preferredExam: e.target.value === "instructor" ? a.preferredExam : e.target.value as ExamTrack,
                      }))}
                    >
                      <option value="sat">SAT student</option>
                      <option value="est-i">EST I student</option>
                      <option value="act">ACT student</option>
                      <option value="instructor">Instructor — administrator approval required</option>
                    </select>
                  </div>
                  {authInput.role === "instructor" && (
                    <p className="notice" role="status">
                      Only an existing administrator can grant instructor access.
                      Create a student account or ask the administrator to approve your registered email.
                    </p>
                  )}
                </>
              )}
              <div className="field">
                <label htmlFor="auth-email">Email address</label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={authInput.email}
                  onChange={(e) =>
                    setAuthInput((a) => ({ ...a, email: e.target.value }))
                  }
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
              <div className="field">
                <label htmlFor="auth-password">Password</label>
                <input
                  id="auth-password"
                  type="password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={authInput.password}
                  onChange={(e) =>
                    setAuthInput((a) => ({ ...a, password: e.target.value }))
                  }
                  placeholder="At least 8 characters"
                  autoComplete={
                    authMode === "login" ? "current-password" : "new-password"
                  }
                />
              </div>
              <button
                type="submit"
                className="btn primary wide"
                disabled={authBusy || !cloudEnabled || (authMode === "register" && authInput.role === "instructor")}
              >
                {authBusy
                  ? "Working…"
                  : authMode === "login"
                    ? "Sign in to your workspace"
                    : "Create account"}{" "}
                {buttonIcon(ArrowRight)}
              </button>
            </form>
            {!cloudEnabled && (
              <div className="notice" style={{ marginTop: 16 }}>
                <strong>Cloud sign-in is not configured yet.</strong>
                <br />
                Both options below are fully usable. Accounts will be available
                after the secure database is connected to this deployment.
              </div>
            )}
            <div className="auth-divider">or start without an account</div>
            <button
              className="btn wide secondary"
              onClick={() => initLocal("local")}
            >
              <HardDrive size={17} /> Continue on this device
            </button>
            <button
              className="btn wide ghost"
              style={{ marginTop: 11 }}
              onClick={() => initLocal("demo")}
            >
              ✦ Explore sample dashboard
            </button>
            <p className="auth-footnote">
              Local progress is private to this browser. Demo scores are
              fictional. SAT Studio is not affiliated with College Board.
            </p>
          </div>
        </section>
      </div>
      {toastMessage && <Toast {...toastMessage} />}
    </>
  );
}
