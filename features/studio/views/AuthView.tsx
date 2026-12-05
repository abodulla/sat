"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Building2, CheckCircle2, Eye, EyeOff,
  GraduationCap, LockKeyhole, Mail, ShieldCheck, Sparkles, Users,
} from "lucide-react";
import { Toast } from "@/components/ui/StudioUI";
import { HybridBrand } from "@/components/atoms/HybridBrand";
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

function AuthFeature({icon,title,description}:{
  icon:ReactNode;title:string;description:string;
}) {
  return <div className="hybrid-auth-feature">
    <span aria-hidden="true">{icon}</span>
    <div><strong>{title}</strong><p>{description}</p></div>
  </div>;
}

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
    setAuthMode(next);setFlow("standard");setSignupStep(0);setError("");setShowPassword(false);
    setSuccessDetail("");
    setMessageDelivery(null);
  }
  function backToLogin(){
    setFlow("standard");setAuthMode("login");setError("");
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
  async function submitRegistration(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError("");
    if(signupStep<2){setSignupStep(step=>step+1);return;}
    if(authInput.password!==confirmPassword){
      setError("Your passwords do not match.");return;
    }
    if(mailUnavailable){
      setError("Account creation is unavailable until verification delivery is configured.");return;
    }
    const result=await signin(event);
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

  return <>
    <div className="auth-page hybrid-auth">
      <section className="auth-showcase" aria-label="About SAT Studio">
        <a className="hybrid-auth-logo" href="/" aria-label="SAT Studio homepage"><HybridBrand/></a>
        <div className="hybrid-auth-visual">
          <span className="hybrid-auth-eyebrow"><Sparkles size={14}/> DIGITAL SAT PREPARATION, IN ONE PLACE</span>
          <h1>Prepare for the SAT.<br/>Understand your results.<br/><em>Choose your next step.</em></h1>
          <p>Work through SAT-style practice questions, review your results, and plan
            what to study next. Personal learning records stay separate from
            classroom activity.</p>
          <div className="hybrid-auth-steps" aria-label="SAT Studio learning approach">
            <div><span>01</span><strong>Practice</strong></div>
            <div><span>02</span><strong>Understand</strong></div>
            <div><span>03</span><strong>Improve</strong></div>
          </div>
          <div className="hybrid-auth-benefits">
            <AuthFeature icon={<GraduationCap size={18}/>} title="Private student records"
              description="Your exam attempts, saved questions, and study history stay personal."/>
            <AuthFeature icon={<BookOpen size={18}/>} title="Instructor tools"
              description="Approved instructors manage their own classrooms and student work."/>
            <AuthFeature icon={<ShieldCheck size={18}/>} title="Role-based access"
              description="Server-side checks protect account roles and workspace permissions."/>
          </div>
        </div>
        <p className="hybrid-auth-visual-footer">SAT Studio · Independent Digital SAT preparation</p>
      </section>

      <main className="auth-form-side" id="auth-main">
        <div className="auth-card">
          {onBackToHome&&<button type="button" className="hybrid-auth-back" onClick={onBackToHome}>
            <ArrowLeft size={15} aria-hidden="true"/> Back to homepage
          </button>}

          {flow==="verification-sent"&&<>
            <div className="hybrid-auth-icon"><Mail size={21}/></div>
            <h2>{localDelivery?"Verify your local account":"Verify your email"}</h2>
            <p role="status">{successDetail||"A one-time verification link is required before you can sign in."}</p>
            {!emailForReset&&<div className="field">
              <label htmlFor="verification-email">Email address</label>
              <input id="verification-email" type="email" autoComplete="email" required
                maxLength={180} placeholder="you@example.com" value={emailForReset}
                onChange={e=>setEmailForReset(e.target.value)}/>
            </div>}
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
            <button type="button" className="hybrid-auth-text-link" onClick={backToLogin}>
              <ArrowLeft size={15}/> Back to sign in
            </button>
          </>}
          {flow==="verified"&&<>
            <div className="hybrid-auth-icon is-success"><CheckCircle2 size={22}/></div>
            <h2>Email verified</h2>
            <p role="status">{successDetail||"Your email address is verified. You can now sign in."}</p>
            <button type="button" className="btn primary wide" onClick={backToLogin}>
              Continue to sign in <ArrowRight size={16}/>
            </button>
          </>}
          {flow==="forgot"&&<>
            <div className="hybrid-auth-icon"><Mail size={21}/></div>
            <h2>Reset your password</h2>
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
            <button type="button" className="hybrid-auth-text-link" onClick={backToLogin}>
              <ArrowLeft size={15}/> Back to sign in
            </button>
          </>}

          {flow==="sent"&&<>
            <div className="hybrid-auth-icon is-success"><Mail size={21}/></div>
            <h2>{localDelivery?"Check your local development mailbox":"Check your email"}</h2>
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
            <h2>Choose a new password</h2>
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
            <h2>Password reset successful</h2>
            <p>Your password has been updated. You can now sign in with your new password.</p>
            <div className="hybrid-auth-info">For security, previous sign-in sessions have been invalidated.</div>
            <button type="button" className="btn primary wide" onClick={backToLogin}>
              Sign in with new password <ArrowRight size={16}/>
            </button>
          </>}

          {!recovery&&<>
            <div className="hybrid-auth-icon">{isSignup?<GraduationCap size={21}/>:<LockKeyhole size={21}/>}</div>
            <h2>{isSignup?"Create your SAT Studio profile":"Welcome back"}</h2>
            <p>{isSignup
              ?"Select your account type, add your details, and set a password."
              :"Open your private SAT Studio workspace."}</p>
            <div className="auth-mode" role="group" aria-label="Account access">
              <button type="button" className={`muted-button ${authMode==="login"?"selected":""}`}
                aria-pressed={authMode==="login"} onClick={()=>changeMode("login")}>Sign in</button>
              <button type="button" className={`muted-button ${isSignup?"selected":""}`}
                aria-pressed={isSignup} onClick={()=>changeMode("register")}>Sign up</button>
            </div>

            {isSignup&&<div className="hybrid-auth-progress" aria-label={`Signup step ${signupStep+1} of 3`}>
              {[0,1,2].map(step=><span key={step} className={signupStep>=step?"is-active":""}/>)}
              <small>Step {signupStep+1} of 3</small>
            </div>}

            {isSignup?<form onSubmit={submitRegistration}>
              {signupStep===0&&<>
                <h3>How will you use SAT Studio?</h3>
                <div className="hybrid-auth-role-options">
                  {ROLE_OPTIONS.map(role=><button key={role.id} type="button"
                    disabled={!role.available} aria-pressed={onboardingRole===role.id}
                    className={`hybrid-auth-role-option ${onboardingRole===role.id?"is-selected":""}`}
                    onClick={()=>setOnboardingRole(role.id)}>
                    <span className="hybrid-auth-role-icon" aria-hidden="true">{role.icon}</span>
                    <span><strong>{role.title}</strong><small>{role.description}</small></span>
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
                <h3>{onboardingRole==="instructor"?"Your instructor profile":
                  onboardingRole==="parent"?"Your parent profile":
                  onboardingRole==="center"?"Your learning center profile":"Your student profile"}</h3>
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
                <h3>Secure your account</h3>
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
                  onClick={()=>{setSignupStep(s=>s-1);setError("");}}>
                  <ArrowLeft size={15}/> Previous
                </button>}
                <button type="submit" className="btn primary" disabled={authBusy||!cloudEnabled||(signupStep===2&&mailUnavailable)}>
                  {authBusy?"Creating…":signupStep===2?"Create account":"Continue"}
                  <ArrowRight size={16}/>
                </button>
              </div>
            </form>:
            <form onSubmit={signin}>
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
                <button type="button" onClick={()=>{
                  setFlow("forgot");setEmailForReset(authInput.email);setError("");
                }}>Forgot password?</button>
                <button type="button" onClick={()=>{
                  setFlow("verification-sent");setEmailForReset(authInput.email);
                  setSuccessDetail("Request a new one-time verification link for your account.");
                  setError("");
                }}>Resend verification email</button>
              </div>
              <button type="submit" className="btn primary wide" disabled={authBusy||!cloudEnabled}>
                {authBusy?"Signing in…":"Sign in to your workspace"} <ArrowRight size={17}/>
              </button>
            </form>}
            <p className="hybrid-auth-switch">
              {isSignup?"Already have an account?":"New to SAT Studio?"}{" "}
              <button type="button" onClick={()=>changeMode(isSignup?"login":"register")}>
                {isSignup?"Sign in":"Create an account"}
              </button>
            </p>
          </>}

          {cloudEnabled&&mailUnavailable&&(isSignup||flow==="forgot"||flow==="verification-sent")&&
            <p className="hybrid-auth-error" role="status">
              {storageProvider==="local-file-dev"
                ?"Email delivery is unavailable for this development server. Check the local email settings in docs/LOCAL-DEVELOPMENT.md, then restart the server."
                :"Verification and recovery email is temporarily unavailable. Please contact the platform administrator."}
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
          <p><a className="hybrid-auth-text-link" href="/help#accounts">Account help</a></p>
          <p className="auth-footnote">
            SAT Studio is independent SAT preparation software, not affiliated with or endorsed by College Board.
          </p>
        </div>
      </main>
    </div>
    {toastMessage&&<Toast {...toastMessage}/>}
  </>;
}
