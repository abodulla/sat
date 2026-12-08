"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Building2, CheckCircle2, Eye, EyeOff,
  GraduationCap, LockKeyhole, Mail, ShieldCheck, Users, Layers, Target, CalendarDays,
} from "lucide-react";
import { Toast } from "@/components/ui/StudioUI";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { PublicThemeToggle } from "@/components/organisms/PublicThemeToggle";
import { PublicAmbientMotion } from "@/components/organisms/PublicAmbientMotion";
import { request } from "@/lib/client/api";
import type { EmailDeliveryMode } from "@/lib/domain/auth-email";
import type { StudioViewProps } from "../useStudioController";

type AuthProps = Pick<StudioViewProps,
  "authMode" | "setAuthMode" | "onboardingRole" | "setOnboardingRole" |
  "signin" | "authInput" | "setAuthInput" | "authBusy" |
  "cloudEnabled" | "storageProvider" | "emailDelivery" | "toastMessage"
> & {onBackToHome?:()=>void};

type RecoveryFlow = "standard" | "forgot" | "sent" | "reset" | "success" | "verification-sent" | "verified";
type RoleOption = "student" | "instructor" | "parent" | "center";

const ROLE_OPTIONS:readonly {
  id:RoleOption;title:string;description:string;available:boolean;icon:ReactNode;
}[] = [
  {id:"student",title:"Student",description:"Study and prepare for the SAT",available:true,icon:<GraduationCap size={20}/>},
  {id:"instructor",title:"Instructor",description:"Teach SAT students (approval required)",available:true,icon:<BookOpen size={20}/>},
  {id:"parent",title:"Parent",description:"Connect with a learner after their approval",available:true,icon:<Users size={20}/>},
  {id:"center",title:"Learning center",description:"Invite approved instructors to your center",available:true,icon:<Building2 size={20}/>},
];

function LocalMailInstructions() {
  return <div className="hybrid-auth-info hybrid-auth-local-mail">
    <strong>Open your local development message</strong>
    <p>In a second terminal in this project, run:</p>
    <code>npm run mail:local -- --email=you@example.com</code>
    <p>Replace <code>you@example.com</code> with your account email, then open the
      link shown in the terminal. This mailbox is private to your development computer.</p>
  </div>;
}

export function AuthView({
  authMode,setAuthMode,onboardingRole,setOnboardingRole,signin,
  authInput,setAuthInput,authBusy,cloudEnabled,storageProvider,emailDelivery,toastMessage,
  onBackToHome,
}:AuthProps) {
  const [flow,setFlow]=useState<RecoveryFlow>("standard");
  const [signupStep,setSignupStep]=useState(0);
  const [emailForReset,setEmailForReset]=useState("");
  const [resetToken,setResetToken]=useState("");
  const [newPassword,setNewPassword]=useState("");
  const [confirmPassword,setConfirmPassword]=useState("");
  const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [successDetail,setSuccessDetail]=useState("");
  const [messageDelivery,setMessageDelivery]=useState<EmailDeliveryMode|null>(null);
  const localDelivery=(messageDelivery??emailDelivery)==="local-outbox";
  const mailUnavailable=emailDelivery==="unavailable";

  useEffect(() => {
    document.getElementById("auth-main")?.focus({ preventScroll: true });
  }, [authMode, signupStep, flow]);

  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    if(params.get("entry")==="reset"){
      const fragment = new URLSearchParams(window.location.hash.replace(/^#/,""));
      setResetToken(fragment.get("token")||params.get("token")||"");
      setFlow("reset");
      // One-time tokens should not linger in browser history or referrers.
      window.history.replaceState(null,"","/");
    } else if(params.get("entry")==="verify") {
      const fragment = new URLSearchParams(window.location.hash.replace(/^#/,""));
      const token=fragment.get("token")||params.get("token")||"";
      window.history.replaceState(null,"","/");
      setFlow("verification-sent");
      setBusy(true);
      if(!token) {
        setError("The verification link is missing. Request a new link from sign in.");
        setBusy(false);
        return;
      }
      void request<{ok:boolean;message:string}>("/api/auth/verify-email","POST",{token})
        .then(result=>{
          setSuccessDetail(result.message);
          setFlow("verified");
        })
        .catch(e=>{
          setError(e instanceof Error?e.message:"Email verification failed. Request a new link.");
        })
        .finally(()=>setBusy(false));
    }
  },[]);

  function changeMode(next:"login"|"register"){
    if(authBusy||busy||(next===authMode&&flow==="standard"))return;
    setAuthMode(next);setFlow("standard");setSignupStep(0);setError("");setShowPassword(false);
    setSuccessDetail("");
    setConfirmPassword("");
    setAuthInput(a=>({...a,password:""}));
    setMessageDelivery(null);
  }
  function backToLogin(){
    if(busy||authBusy)return;
    setFlow("standard");setAuthMode("login");setError("");setShowPassword(false);
    setAuthInput(a=>({...a,password:""}));
    setNewPassword("");setConfirmPassword("");setResetToken("");setSuccessDetail("");
    setMessageDelivery(null);
  }
  async function resendVerification(){
    if(!emailForReset.trim()){
      setError("Enter the email address you used to create your account.");
      return;
    }
    setError("");setBusy(true);
    try {
      const result=await request<{ok:boolean;message:string;emailDelivery?:EmailDeliveryMode}>(
        "/api/auth/resend-verification","POST",{email:emailForReset},
      );
      setSuccessDetail(result.message);
      setMessageDelivery(result.emailDelivery??emailDelivery);
    }catch(e){setError(e instanceof Error?e.message:"Verification email is unavailable.");}
    finally{setBusy(false);}
  }
  async function requestReset(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError("");setBusy(true);
    try {
      const result=await request<{ok:boolean;message:string;emailDelivery?:EmailDeliveryMode}>(
        "/api/auth/reset-request","POST",{email:emailForReset},
      );
      setSuccessDetail(result.message);
      setMessageDelivery(result.emailDelivery??emailDelivery);
      setFlow("sent");
    }catch(e){setError(e instanceof Error?e.message:"Recovery email is unavailable.");}
    finally{setBusy(false);}
  }
  async function confirmReset(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError("");
    if(newPassword!==confirmPassword){
      setError("Your new passwords do not match.");return;
    }
    if(!resetToken){
      setError("The recovery link is missing. Request a new link.");return;
    }
    setBusy(true);
    try {
      await request("/api/auth/reset-confirm","POST",{
        token:resetToken,password:newPassword,
      });
      setNewPassword("");setConfirmPassword("");setResetToken("");
      setFlow("success");
    }catch(e){setError(e instanceof Error?e.message:"Password reset failed.");}
    finally{setBusy(false);}
  }
  async function submitLogin(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(authBusy||busy)return;
    setError("");
    const result=await signin(event);
    if(result?.error)setError(result.error);
  }
  async function submitRegistration(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(authBusy||busy)return;
    setError("");
    if(signupStep<2){setShowPassword(false);setSignupStep(step=>step+1);return;}
    if(authInput.password!==confirmPassword){
      setError("Your passwords do not match.");return;
    }
    if(mailUnavailable){
      setError("Account creation is unavailable until verification delivery is configured.");return;
    }
    const result=await signin(event);
    if(result?.error){setError(result.error);return;}
    if(result?.verificationRequired){
      setEmailForReset(result.email??authInput.email);
      setMessageDelivery(result.emailDelivery??emailDelivery);
      setConfirmPassword("");setShowPassword(false);
      setSuccessDetail(result.emailDelivery==="local-outbox"&&result.emailSavedLocally
        ?"Your verification message was saved to the local development mailbox. Open its one-time link to activate your local account. No email was sent."
        :result.emailSent
        ?"We sent a one-time verification link. Open it to activate your account."
        :"Your account is pending verification, but the verification message could not be delivered. You can try requesting the link again.");
      setFlow("verification-sent");
    }
  }
  const isSignup=authMode==="register"&&flow==="standard";
  const recovery=flow!=="standard";
  const pending=authBusy||busy;
  const currentRole=ROLE_OPTIONS.find(role=>role.id===onboardingRole)??ROLE_OPTIONS[0];
  const signupSteps=["Account type","Profile details","Password"];
  const passwordMatches=confirmPassword.length>0&&authInput.password===confirmPassword;

  return <>
    <div className="public-landing platinum-auth">
      <a className="public-skip" href="#auth-main">Skip to account form</a>
      <header className="platinum-auth-header">
        <a className="hybrid-auth-logo" href="/"><HybridBrand/></a>
        <div className="platinum-auth-header-actions">
          <a className="public-button public-button--quiet" href="/help">Help &amp; guides</a>
          <PublicThemeToggle/>
        </div>
      </header>
      <div className="auth-page hybrid-auth">
      <aside className="auth-showcase" aria-label="About SAT Studio">
        <div className="hybrid-auth-visual">
          <span className="hybrid-auth-eyebrow"><Layers size={15} aria-hidden="true"/> Your digital SAT workspace</span>
          <p className="hybrid-auth-visual-title">{recovery?"Get back to your":isSignup?"Make your next":"Pick up where you"} <span>{recovery?"workspace.":isSignup?"study session count.":"left off."}</span></p>
          <p>{recovery?"Use your account email to verify your identity or recover access.":isSignup?"Choose a profile that fits how you study, teach, or support a learner.":"Return to your personal study tools, classroom activities, or approved connected accounts."}</p>
          <div className="platinum-auth-preview" aria-label={isSignup?"Selected account type":"Workspace overview"}>
            <div className="platinum-auth-preview-bar"><span><Layers size={15} aria-hidden="true"/> SAT Studio</span><small>{isSignup?"Account setup":"Account access"}</small></div>
            {isSignup?<div className="platinum-auth-preview-content">
              <div className="platinum-auth-preview-role"><span className="hybrid-auth-role-icon" aria-hidden="true">{currentRole.icon}</span><div><strong>{currentRole.title}</strong><p>{currentRole.description}</p></div></div>
              <div className="platinum-auth-preview-steps">{signupSteps.map((label,index)=><div key={label} data-current={signupStep===index}><span>{signupStep>index?<CheckCircle2 size={15} aria-hidden="true"/>:String(index+1).padStart(2,"0")}</span><strong>{label}</strong></div>)}</div>
            </div>:<div className="platinum-auth-preview-content">
              <div className="platinum-auth-feature"><Target size={19} aria-hidden="true"/><div><strong>Practice and review</strong><p>Focused SAT practice and exam history</p></div></div>
              <div className="platinum-auth-feature"><CalendarDays size={19} aria-hidden="true"/><div><strong>Plan your next step</strong><p>Study plans and classroom work</p></div></div>
              <div className="platinum-auth-feature"><ShieldCheck size={19} aria-hidden="true"/><div><strong>Permission-based access</strong><p>Your account and approved connections</p></div></div>
            </div>}
          </div>
        </div>
        <p className="hybrid-auth-visual-footer">Independent Digital SAT preparation</p>
      </aside>

      <main className="auth-form-side" id="auth-main" tabIndex={-1}>
        <div className="auth-card" data-platinum-surface="card" aria-busy={pending}>
          {onBackToHome&&<button type="button" className="hybrid-auth-back" disabled={pending} onClick={onBackToHome}>
            <ArrowLeft size={15} aria-hidden="true"/> Back to homepage
          </button>}

          {flow==="verification-sent"&&<>
            <div className="hybrid-auth-icon"><Mail size={21}/></div>
            <h1>{localDelivery?"Verify your local account":"Verify your email"}</h1>
            <p role="status">{successDetail||"A one-time verification link is required before you can sign in."}</p>
            <div className="field">
              <label htmlFor="verification-email">Email address</label>
              <input id="verification-email" type="email" autoComplete="email" required
                maxLength={180} placeholder="you@example.com" value={emailForReset}
                onChange={e=>setEmailForReset(e.target.value)}/>
            </div>
            <div className="hybrid-auth-info">
              Verification links expire after 24 hours and can be used only once.
              If you did not create this account, you can ignore the message.
            </div>
            {localDelivery&&<LocalMailInstructions/>}
            {error&&<p className="hybrid-auth-error" role="alert">{error}</p>}
            <button type="button" className="btn primary wide" onClick={()=>void resendVerification()}
              disabled={busy||!cloudEnabled||mailUnavailable}>
              {busy?(localDelivery?"Saving…":"Sending…"):"Resend verification link"} <ArrowRight size={16}/>
            </button>
            <button type="button" className="hybrid-auth-text-link" disabled={pending} onClick={backToLogin}>
              <ArrowLeft size={15}/> Back to sign in
            </button>
          </>}
          {flow==="verified"&&<>
            <div className="hybrid-auth-icon is-success"><CheckCircle2 size={22}/></div>
            <h1>Email verified</h1>
            <p role="status">{successDetail||"Your email address is verified. You can now sign in."}</p>
            <button type="button" className="btn primary wide" disabled={pending} onClick={backToLogin}>
              Continue to sign in <ArrowRight size={16}/>
            </button>
          </>}
          {flow==="forgot"&&<>
            <div className="hybrid-auth-icon"><Mail size={21}/></div>
            <h1>Reset your password</h1>
            <p>{localDelivery
              ?"Enter the email connected to your local SAT Studio account. A single-use recovery link will be saved to the local development mailbox."
              :"Enter the email connected to your SAT Studio account. We'll send a secure, single-use recovery link."}</p>
            <form onSubmit={requestReset}>
              <div className="field">
                <label htmlFor="recovery-email">Email address</label>
                <input id="recovery-email" type="email" autoComplete="email" required
                  maxLength={180} placeholder="you@example.com"
                  value={emailForReset} onChange={e=>setEmailForReset(e.target.value)}/>
              </div>
              {error&&<p className="hybrid-auth-error" role="alert">{error}</p>}
              <button className="btn primary wide" disabled={busy||!cloudEnabled||mailUnavailable}>
                {busy?"Preparing…":localDelivery?"Create recovery link":"Send recovery link"} <ArrowRight size={16}/>
              </button>
            </form>
            <button type="button" className="hybrid-auth-text-link" disabled={pending} onClick={backToLogin}>
              <ArrowLeft size={15}/> Back to sign in
            </button>
          </>}

          {flow==="sent"&&<>
            <div className="hybrid-auth-icon is-success"><Mail size={21}/></div>
            <h1>{localDelivery?"Check your local development mailbox":"Check your email"}</h1>
            <p role="status">{successDetail}</p>
            <div className="hybrid-auth-info">
              Recovery links expire after 15 minutes and can be used only once.
              {!localDelivery&&" Check your spam folder if the message isn't visible."}
            </div>
            {localDelivery&&<LocalMailInstructions/>}
            <button type="button" className="btn primary wide" onClick={backToLogin}>
              Return to sign in <ArrowRight size={16}/>
            </button>
          </>}

          {flow==="reset"&&<>
            <div className="hybrid-auth-icon"><ShieldCheck size={21}/></div>
            <h1>Choose a new password</h1>
            <p>Make a new password for your account. This will invalidate previous sign-in sessions.</p>
            <form onSubmit={confirmReset}>
              <div className="field"><label htmlFor="reset-password">New password</label>
                <input id="reset-password" type="password" autoComplete="new-password"
                  required minLength={8} maxLength={128} placeholder="At least 8 characters"
                  value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></div>
              <div className="field"><label htmlFor="reset-confirm">Confirm new password</label>
                <input id="reset-confirm" type="password" autoComplete="new-password"
                  required minLength={8} maxLength={128} placeholder="Repeat your password"
                  value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></div>
              {error&&<p className="hybrid-auth-error" role="alert">{error}</p>}
              <button type="submit" className="btn primary wide" disabled={busy||!cloudEnabled}>
                {busy?"Updating…":"Set new password"} <ArrowRight size={16}/>
              </button>
            </form>
            <button type="button" className="hybrid-auth-text-link" onClick={()=>{
              setEmailForReset("");setFlow("forgot");setError("");
            }}>Request another link</button>
          </>}

          {flow==="success"&&<>
            <div className="hybrid-auth-icon is-success"><CheckCircle2 size={22}/></div>
            <h1>Password reset successful</h1>
            <p>Your password has been updated. You can now sign in with your new password.</p>
            <div className="hybrid-auth-info">For security, previous sign-in sessions have been invalidated.</div>
            <button type="button" className="btn primary wide" onClick={backToLogin}>
              Sign in with new password <ArrowRight size={16}/>
            </button>
          </>}

          {!recovery&&<>
            <div className="hybrid-auth-icon">{isSignup?<GraduationCap size={21}/>:<LockKeyhole size={21}/>}</div>
            <h1>{isSignup?"Create your SAT Studio profile":"Welcome back"}</h1>
            <p>{isSignup
              ?"Select your account type, add your details, and set a password."
              :"Open your private SAT Studio workspace."}</p>
            <div className="auth-mode" role="group" aria-label="Account access">
              <button type="button" className={`muted-button ${authMode==="login"?"selected":""}`}
                aria-pressed={authMode==="login"} disabled={pending} onClick={()=>changeMode("login")}>Sign in</button>
              <button type="button" className={`muted-button ${isSignup?"selected":""}`}
                aria-pressed={isSignup} disabled={pending} onClick={()=>changeMode("register")}>Sign up</button>
            </div>

            {isSignup&&<div className="hybrid-auth-progress" aria-label={`Signup step ${signupStep+1} of 3`}>
              <ol>{signupSteps.map((label,index)=><li key={label} aria-current={signupStep===index?"step":undefined} className={signupStep>=index?"is-active":""}><span>{signupStep>index?<CheckCircle2 size={16} aria-hidden="true"/>:index+1}</span><small>{label}</small></li>)}</ol>
              <p role="status">Step {signupStep+1} of 3</p>
            </div>}

            {isSignup?<form onSubmit={submitRegistration}>
              {signupStep===0&&<>
                <h2>How will you use SAT Studio?</h2>
                <div className="hybrid-auth-role-options">
                  {ROLE_OPTIONS.map(role=><button key={role.id} type="button"
                    disabled={!role.available||pending} aria-pressed={onboardingRole===role.id}
                    className={`hybrid-auth-role-option ${onboardingRole===role.id?"is-selected":""}`}
                    onClick={()=>setOnboardingRole(role.id)}>
                    <span className="hybrid-auth-role-icon" aria-hidden="true">{role.icon}</span>
                    <span><strong>{role.title}</strong><small>{role.description}</small></span>
                    {onboardingRole===role.id&&<CheckCircle2 className="platinum-auth-selected" size={16} aria-hidden="true"/>}
                    {!role.available&&<em>Planned</em>}
                  </button>)}
                </div>
                {onboardingRole==="instructor"&&<p className="hybrid-auth-info">
                  Your initial account will be a student account. An instructor access request
                  will be sent to an administrator after you verify your account and sign in. Teaching permissions
                  are not activated until approval.
                </p>}
              </>}

              {signupStep===1&&<>
                <h2>{onboardingRole==="instructor"?"Your instructor profile":
                  onboardingRole==="parent"?"Your parent profile":
                  onboardingRole==="center"?"Your learning center profile":"Your student profile"}</h2>
                <p className="hybrid-auth-step-copy">These details identify your account.
                  You can edit your display name in workspace settings later.</p>
                <div className="field"><label htmlFor="auth-name">Your name</label>
                  <input id="auth-name" autoComplete="name" required minLength={2} maxLength={60}
                    placeholder="Full name" value={authInput.name}
                    onChange={e=>setAuthInput(a=>({...a,name:e.target.value}))}/></div>
                <div className="field"><label htmlFor="auth-email">Email address</label>
                  <input id="auth-email" type="email" autoComplete="email" required maxLength={180}
                    placeholder="you@example.com" value={authInput.email}
                    onChange={e=>setAuthInput(a=>({...a,email:e.target.value}))}/></div>
              </>}

              {signupStep===2&&<>
                <h2>Secure your account</h2>
                <p className="hybrid-auth-step-copy">Choose a password you don't use for another service.</p>
                <div className="field"><label htmlFor="auth-password">Password</label>
                  <div className="hybrid-auth-password">
                    <input id="auth-password" type={showPassword?"text":"password"}
                      autoComplete="new-password" minLength={8} maxLength={128} required
                      placeholder="At least 8 characters" value={authInput.password}
                      onChange={e=>setAuthInput(a=>({...a,password:e.target.value}))}/>
                    <button type="button" aria-label={showPassword?"Hide password":"Show password"}
                      onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button>
                  </div></div>
                <div className="field"><label htmlFor="auth-confirm">Confirm password</label>
                  <input id="auth-confirm" type="password" required minLength={8} maxLength={128}
                    autoComplete="new-password" placeholder="Repeat your password"
                    value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></div>
                <div className="platinum-auth-password-checks" aria-label="Password requirements">
                  <span data-met={authInput.password.length>=8}><CheckCircle2 size={15} aria-hidden="true"/> At least 8 characters <span className="platinum-auth-check-state">{authInput.password.length>=8?"Met":"Not met"}</span></span>
                  <span data-met={passwordMatches}><CheckCircle2 size={15} aria-hidden="true"/> Passwords match <span className="platinum-auth-check-state">{passwordMatches?"Met":"Not met"}</span></span>
                </div>
                <p className="hybrid-auth-info">
                  {onboardingRole==="instructor"
                    ?"Instructor privileges require a separate administrator approval. Your account starts without teaching access."
                    :onboardingRole==="parent"
                      ?"A student's permission is required before progress is shared."
                      :onboardingRole==="center"
                        ?"Instructors must approve invitations before class summaries are visible."
                        :"Your personal SAT results and study data belong to your own workspace."}
                </p>
              </>}

              {error&&<p className="hybrid-auth-error" role="alert">{error}</p>}
              <div className="hybrid-auth-signup-actions">
                {signupStep>0&&<button type="button" className="btn ghost"
                  disabled={pending} onClick={()=>{setSignupStep(s=>s-1);setError("");setShowPassword(false);}}>
                  <ArrowLeft size={15}/> Previous
                </button>}
                <button type="submit" className="btn primary" disabled={authBusy||!cloudEnabled||(signupStep===2&&mailUnavailable)}>
                  {authBusy?"Creating…":signupStep===2?"Create account":"Continue"}
                  <ArrowRight size={16}/>
                </button>
              </div>
            </form>:
            <form onSubmit={submitLogin}>
              <div className="field"><label htmlFor="auth-email">Email address</label>
                <input id="auth-email" type="email" autoComplete="email" required maxLength={180}
                  placeholder="you@example.com" value={authInput.email}
                  onChange={e=>setAuthInput(a=>({...a,email:e.target.value}))}/></div>
              <div className="field"><label htmlFor="auth-password">Password</label>
                <div className="hybrid-auth-password">
                  <input id="auth-password" type={showPassword?"text":"password"}
                    autoComplete="current-password" minLength={8} maxLength={128} required
                    placeholder="Enter your password" value={authInput.password}
                    onChange={e=>setAuthInput(a=>({...a,password:e.target.value}))}/>
                  <button type="button" aria-label={showPassword?"Hide password":"Show password"}
                    onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button>
                </div></div>
              <div className="hybrid-auth-login-links">
                <span>Secure sign-in for all active roles</span>
                <button type="button" disabled={pending} onClick={()=>{
                  setFlow("forgot");setEmailForReset(authInput.email);setError("");
                }}>Forgot password?</button>
                <button type="button" disabled={pending} onClick={()=>{
                  setFlow("verification-sent");setEmailForReset(authInput.email);
                  setSuccessDetail("Request a new one-time verification link for your account.");
                  setError("");
                }}>Resend verification email</button>
              </div>
              {error&&<p className="hybrid-auth-error" role="alert">{error}</p>}
              <button type="submit" className="btn primary wide" disabled={authBusy||!cloudEnabled}>
                {authBusy?"Signing in…":"Sign in to your workspace"} <ArrowRight size={17}/>
              </button>
            </form>}
            <p className="hybrid-auth-switch">
              {isSignup?"Already have an account?":"New to SAT Studio?"}{" "}
              <button type="button" disabled={pending} onClick={()=>changeMode(isSignup?"login":"register")}>
                {isSignup?"Sign in":"Create an account"}
              </button>
            </p>
          </>}

          {cloudEnabled&&mailUnavailable&&(isSignup||flow==="forgot"||flow==="verification-sent")&&
            <p className="hybrid-auth-error" role="status">
              {storageProvider==="local-file-dev"
                ?"Email delivery is unavailable for this development server. Check the local email settings in docs/LOCAL-DEVELOPMENT.md, then restart the server."
                :"Verification and recovery email is temporarily unavailable."}
            </p>}
          {storageProvider==="local-file-dev"&&
            <p className="hybrid-auth-notice" role="status">
              Local accounts and learning records are saved on this computer.
              {emailDelivery==="local-outbox"&&" Verification and recovery messages stay in the local development mailbox. No email is sent."}
              {emailDelivery==="resend"&&" Verification and recovery messages use your configured email provider."}
            </p>}
          {!cloudEnabled&&<p className="hybrid-auth-error" role="status">
            Private accounts are unavailable until secure storage is configured.
          </p>}
          <p><a className="hybrid-auth-text-link" href="/help#accounts">Account help</a>{" · "}
            <a className="hybrid-auth-text-link" href="/help#contact-support">Support contact</a></p>
          <nav className="platinum-auth-legal" aria-label="Account policies"><a href="/privacy">Privacy</a><span aria-hidden="true">·</span><a href="/terms">Terms of service</a></nav>
        </div>
      </main>
      </div>
      <footer className="platinum-auth-footer">
        <p>SAT Studio is independent SAT preparation software, not affiliated with or endorsed by College Board.</p>
        <PublicAmbientMotion/>
      </footer>
      {toastMessage&&(!toastMessage.error||toastMessage.message!==error)&&<Toast {...toastMessage}/>}
    </div>
  </>;
}
