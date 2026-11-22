"use client";
import { Brand, Toast, buttonIcon } from "@/components/ui/StudioUI";
import { ArrowRight, Sparkles, ShieldCheck, BookOpen, Users } from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
import { ArrowLeft } from "lucide-react";
export function AuthView({
  authMode,
  setAuthMode,
  signin,
  authInput,
  setAuthInput,
  authBusy,
  cloudEnabled,
  storageProvider,
  toastMessage,
  onBackToHome,
}: Pick<
  StudioViewProps,
  | "authMode"
  | "setAuthMode"
  | "signin"
  | "authInput"
  | "setAuthInput"
  | "authBusy"
  | "cloudEnabled"
  | "storageProvider"
  | "toastMessage"
> & { onBackToHome?: () => void }) {
  return (
    <>
      <div className="auth-page">
        <section className="auth-showcase">
          <Brand />
          <div className="auth-hero">
            <div className="badge-new">✦ SAT STUDIO — YOUR LEARNING WORKSPACE</div>
            <h1>
              Your score,
              <br />
              <em>in progress.</em>
            </h1>
            <p>
              Build SAT skills with guided practice, progress tracking,
              personalized study tools and clear next steps.
            </p>
            <div className="landing-benefits">
              <span>Smart analytics</span>
              <span>Practice questions</span>
              <span>Personalized plans</span>
            </div>
          </div>
          <div className="auth-preview">
            <span className="muted tiny">THREE PRIVATE WORKSPACES · ONE PLATFORM</span>
            <div className="dash-action-stack" style={{marginTop:18}}>
              <div className="dash-auth-feature"><BookOpen size={20}/><span><strong>SAT Student</strong><small>Personal tests, learning plans and progress</small></span></div>
              <div className="dash-auth-feature"><Users size={20}/><span><strong>Instructor</strong><small>Own classrooms and teacher tools</small></span></div>
              <div className="dash-auth-feature"><ShieldCheck size={20}/><span><strong>Administrator</strong><small>Verified permissions and account management</small></span></div>
            </div>
            <p className="cloud-note">No example scores. Your account loads your own real data.</p>
          </div>
          <div className="auth-footer">
            © {new Date().getFullYear()} SAT Studio · An independent learning
            project
          </div>
        </section>
        <section className="auth-form-side">
          <div className="auth-card">
            {onBackToHome && (
              <button type="button" className="public-back-link" onClick={onBackToHome}>
                <ArrowLeft size={16} aria-hidden="true" /> Back to SAT Studio home
              </button>
            )}
            <div className="auth-icon">
              <Sparkles />
            </div>
            <h2>
              {authMode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p>
              {authMode === "login"
                ? "Pick up where your progress left off."
                : "Create a student account to start your SAT preparation."}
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
                  <p className="muted" style={{fontSize:13}}>
                    Public registration creates a SAT student account.
                    Instructors and administrators are approved by an administrator.
                  </p>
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
                disabled={authBusy || !cloudEnabled}
              >
                {authBusy
                  ? "Working…"
                  : authMode === "login"
                    ? "Sign in to your workspace"
                    : "Create account"}{" "}
                {buttonIcon(ArrowRight)}
              </button>
            </form>
            {storageProvider==="local-file-dev" && (
              <div className="notice" role="status" style={{marginTop:16}}>
                <strong>Local development accounts enabled.</strong>
                <p>Accounts and SAT progress are saved only on this computer. Sign up here to create a local account; online accounts need their original cloud database.</p>
              </div>
            )}
            {!cloudEnabled && (
              <div className="notice" style={{ marginTop: 16 }}>
                <strong>Cloud sign-in is not configured yet.</strong>
                <br />
                Private account workspaces require a configured cloud database.
              </div>
            )}
            <p className="auth-footnote">
              SAT Studio is an independent learning platform and is not affiliated with College Board.
            </p>
          </div>
        </section>
      </div>
      {toastMessage && <Toast {...toastMessage} />}
    </>
  );
}
