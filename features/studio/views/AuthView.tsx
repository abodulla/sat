"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Building2, CheckCircle2, Eye, EyeOff,
  GraduationCap, LockKeyhole, Mail, ShieldCheck, Users, Layers,
} from "lucide-react";
import { Toast } from "@/components/ui/StudioUI";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { PublicThemeToggle } from "@/components/organisms/PublicThemeToggle";
import { PublicAmbientMotion } from "@/components/organisms/PublicAmbientMotion";
import { request } from "@/lib/client/api";
import { validTarget } from "@/lib/domain/scores";
import { validAccountName, type StudentAcademicProfile } from "@/lib/domain/account-profile";
import { AcademicProfileFields } from "../AcademicProfileFields";
import { ReportedBaselineFields, type BaselineDraft } from "../ReportedBaselineFields";
import { parseReportedSatBaseline } from "@/lib/domain/reported-sat-baseline";
import { localDateKey } from "@/lib/domain/study";
import type { StudentOnboarding } from "@/lib/domain/registration-onboarding";
import type { EmailDeliveryMode } from "@/lib/domain/auth-email";
import type { WorkspaceExperience } from "@/lib/domain/workspace-experience";
import { WorkspaceExperiencePicker } from "../WorkspaceExperiencePicker";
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

const ROLE_STEPS: Record<RoleOption, readonly string[]> = {
  student: ["Account type","Personal details","SAT goals","Study routine","Layout","Account security"],
  instructor: ["Account type","Instructor profile","Teaching access","Account security"],
  parent: ["Account type","Parent profile","Learner connection","Account security"],
  center: ["Account type","Center profile","Center setup","Account security"],
};
const ROLE_GUIDES = {
  instructor: { title: "Prepare your teaching workspace.", lead: "Teaching tools become available only after an administrator approves your request.", items: [["Verify your email","Confirm your account and sign in to submit the instructor access request."],["Wait for approval","Your initial account does not have teaching permissions."],["Create a classroom","After approval, set up your class, invite students and prepare assignments."]], confirm:"I understand that instructor access requires approval." },
  parent: { title: "Connect with your learner.", lead: "Your parent account is separate from the student's own SAT workspace.", items: [["Create your parent account","Use your own name and email address."],["Request a connection","After sign-in, use My Children to request an approved link."],["Follow shared progress","View only the information the student has agreed to share."]], confirm:"I understand that learner access requires their permission." },
  center: { title: "Set up your learning center.", lead: "Your center coordinates instructors and approved classrooms, not private student practice.", items: [["Create your center profile","Use the center's display name and an email you control."],["Invite instructors","Instructors must approve the invitation."],["Connect classrooms","Classroom access is approved separately; reports follow those permissions."]], confirm:"I understand that instructor and classroom access require approval." },
} as const;
const STUDY_DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"] as const;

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
  const [stepDirection,setStepDirection]=useState<"forward"|"backward">("forward");
  const [academicProfile,setAcademicProfile]=useState<StudentAcademicProfile>({});
  const [includeBaseline,setIncludeBaseline]=useState(false);
  const [baselineDraft,setBaselineDraft]=useState<BaselineDraft>({date:"",rw:"",math:"",source:"Bluebook practice"});
  const [targetScore,setTargetScore]=useState("1500");
  const [targetDate,setTargetDate]=useState("");
  const [studyMinutes,setStudyMinutes]=useState(30);
  const [studyDays,setStudyDays]=useState<boolean[]>([false,true,true,true,true,true,false]);
  const [roleReviewed,setRoleReviewed]=useState(false);
  const [workspaceExperience, setWorkspaceExperience] = useState<WorkspaceExperience>("ai");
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
    const target=authMode==="register"&&flow==="standard"?"auth-step-heading":"auth-main";
    const heading=document.getElementById(target);
    heading?.focus({ preventScroll: true });
    if(target==="auth-step-heading"&&heading){
      const rail=document.querySelector(".platinum-auth-stepbar");
      const bounds=heading.getBoundingClientRect();
      const visibleTop=Math.max(0,rail?.getBoundingClientRect().bottom??0)+12;
      if(bounds.top<visibleTop||bounds.bottom>window.innerHeight-32){
        heading.scrollIntoView({block:"start",behavior:"instant"});
      }
    }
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
    setAuthMode(next);setFlow("standard");setStepDirection("forward");setSignupStep(0);setError("");setShowPassword(false);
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
  function previousStep(target=signupStep-1){
    if(authBusy||busy||target<0||target>=signupStep)return;
    setStepDirection("backward");setError("");setShowPassword(false);setSignupStep(target);
  }
  async function submitRegistration(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(authBusy||busy)return;
    setError("");
    // The native form constraints apply only to the currently mounted step.
    // Keep the complete draft in React state; never submit from an intermediate step.
    if(signupStep===1){
      if(!validAccountName(authInput.name)){setError("Enter a name with 2–60 characters.");return;}
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authInput.email.trim())){setError("Enter a valid email address.");return;}
    }
    const baseline=onboardingRole==="student"&&includeBaseline
      ? parseReportedSatBaseline({...baselineDraft,rw:Number(baselineDraft.rw),math:Number(baselineDraft.math)},localDateKey())
      : null;
    if(onboardingRole==="student"&&(signupStep===2||signupStep===ROLE_STEPS.student.length-1)){
      if(!validTarget(Number(targetScore))){setError("Choose an SAT target from 400 to 1600 in increments of 10.");return;}
      if(includeBaseline&&!baseline){setError("Enter a valid previous test date and both section scores (200–800 in increments of 10), or remove the previous result.");return;}
    }
    if(onboardingRole==="student"&&signupStep===3&&!studyDays.some(Boolean)){setError("Choose at least one study day.");return;}
    if(onboardingRole!=="student"&&signupStep===2&&!roleReviewed){setError("Review the setup requirements before continuing.");return;}
    if(signupStep<ROLE_STEPS[onboardingRole].length-1){setStepDirection("forward");setShowPassword(false);setSignupStep(step=>step+1);return;}
    if(authInput.name.trim().length<2||!authInput.email.trim()){
      setError("Complete your personal details before creating your account.");return;
    }
    if(authInput.password.length<8||authInput.password.length>128){
      setError("Choose a password between 8 and 128 characters.");return;
    }
    if(authInput.password!==confirmPassword){
      setError("Your passwords do not match.");return;
    }
    if(mailUnavailable){
      setError("Account creation is unavailable until verification delivery is configured.");return;
    }
    const preferences:StudentOnboarding|undefined=onboardingRole==="student"?{...academicProfile,...(baseline?{reportedBaseline:baseline}:{}),target:Number(targetScore),...(targetDate?{targetDate}:{}),weekdayMinutes:studyDays.map(day=>day?studyMinutes:0)}:undefined;
    const result=await signin(event, preferences, onboardingRole === "student" ? workspaceExperience : undefined);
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
  const signupSteps=ROLE_STEPS[onboardingRole];
  const lastStep=signupSteps.length-1;
  const isWorkspaceChoice = onboardingRole === "student" && signupStep === 4;
  const roleGuide=onboardingRole==="student"?null:ROLE_GUIDES[onboardingRole];
  const passwordMatches=confirmPassword.length>0&&authInput.password===confirmPassword;

  return <>
    <div className="public-landing platinum-auth" data-auth-mode={isSignup?"register":recovery?"recovery":"login"}>
      <a className="public-skip" href="#auth-main">Skip to account form</a>
      <header className="platinum-auth-header">
        <a className="hybrid-auth-logo" href="/"><HybridBrand/></a>
        <div className="platinum-auth-header-actions">
          <a className="public-button public-button--quiet" href="/help">Help &amp; guides</a>
          <PublicThemeToggle/>
        </div>
      </header>
      {isSignup&&<nav className="platinum-auth-stepbar" aria-label="Account creation progress" data-step={signupStep+1} data-count={signupSteps.length}>
        <div className="platinum-step-timeline">
          <div className="platinum-step-track" aria-hidden="true"><div className="platinum-step-fill" style={{width:(signupStep/(signupSteps.length-1)*100)+"%"}}/></div>
        <ol>
          {signupSteps.map((label,index)=><li key={label} aria-current={signupStep===index?"step":undefined} data-state={index<signupStep?"complete":index===signupStep?"current":"upcoming"}>
            <button type="button" disabled={pending||index>=signupStep} onClick={()=>previousStep(index)} aria-label={index<signupStep?`Return to step ${index+1}: ${label}`:`Step ${index+1}: ${label}`}>
              <span className="platinum-step-number">{index<signupStep?<CheckCircle2 size={19} aria-hidden="true"/>:index+1}</span>
              <span className="platinum-step-label"><strong>{label}</strong></span>
            </button>
          </li>)}
        </ol>
        </div>
        <span className="platinum-auth-sr-only" role="status" aria-atomic="true">{signupSteps[signupStep]}</span>
      </nav>}
      <div className="auth-page hybrid-auth">
      <aside className="auth-showcase" aria-label="About SAT Studio">
        <div className="hybrid-auth-visual">
          <span className="hybrid-auth-eyebrow"><Layers size={15} aria-hidden="true"/> Your digital SAT workspace</span>
          <p className="hybrid-auth-visual-title">{recovery?"Get back to your":isSignup?"Your next chapter.":"Good to"} <span>{recovery?"workspace.":isSignup?"Starts here.":"see you again."}</span></p>
          <p>{recovery?"Verify your email or recover access to your account.":isSignup?"A dedicated space to learn, practice and move forward.":"Return to your personal study tools, classroom activities, or approved connected accounts."}</p>
          <div className="platinum-auth-sculpture" aria-hidden="true">
            <div className="platinum-auth-sculpture-halo"/>
            <div className="platinum-auth-orbit platinum-auth-orbit--one"/>
            <div className="platinum-auth-orbit platinum-auth-orbit--two"/>
            <div className="platinum-auth-orbit platinum-auth-orbit--three"/>
            <div className="platinum-auth-orb"/>
            <div className="platinum-auth-satellite"/>
            <span className="platinum-auth-art-index">SAT / 01</span>
          </div>
        </div>
        <p className="hybrid-auth-visual-footer"><span>SAT STUDIO / DIGITAL SAT</span><span>Learn. Practice. Improve.</span></p>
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
            <span className="platinum-auth-form-kicker">{isSignup?"Account setup":"Your private workspace"}</span>
            <h1>{isSignup?"Create your SAT Studio profile":"Welcome back"}</h1>
            <p>{isSignup?"Make your next step count.":"Enter your details to continue to your workspace."}</p>
            {isSignup?<form onSubmit={submitRegistration} className="platinum-registration-form">
              <div className="platinum-registration-viewport">
              <div key={signupStep} className="platinum-registration-panel" data-direction={stepDirection} data-step={signupStep+1}
                data-layout-choice={isWorkspaceChoice ? "" : undefined}>
              {signupStep===0&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>Choose your account type.</h2>
                <p className="hybrid-auth-step-copy">How will you use SAT Studio?</p>
                <div className="hybrid-auth-role-options">
                  {ROLE_OPTIONS.map(role=><button key={role.id} type="button"
                    disabled={!role.available||pending} aria-pressed={onboardingRole===role.id}
                    className={`hybrid-auth-role-option ${onboardingRole===role.id?"is-selected":""}`}
                    onClick={()=>{if(role.id!==onboardingRole){setOnboardingRole(role.id);setRoleReviewed(false);setError("");}}}>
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
                <h2 id="auth-step-heading" tabIndex={-1}>{onboardingRole==="center"?"Introduce your learning center.":onboardingRole==="instructor"?"Introduce yourself as an instructor.":onboardingRole==="parent"?"Set up your parent profile.":"Tell us about yourself."}</h2>
                <p className="hybrid-auth-step-copy">These details identify your account.
                  You can edit your display name in workspace settings later.</p>
                <div className="field"><label htmlFor="auth-name">{onboardingRole==="center"?"Learning center name":"Your name"}</label>
                  <input id="auth-name" autoComplete="name" required minLength={2} maxLength={60}
                    placeholder={onboardingRole==="center"?"Center display name":"Full name"} value={authInput.name}
                    onChange={e=>setAuthInput(a=>({...a,name:e.target.value}))}/></div>
                <div className="field"><label htmlFor="auth-email">Email address</label>
                  <input id="auth-email" type="email" autoComplete="email" required maxLength={180}
                    placeholder="you@example.com" value={authInput.email}
                    onChange={e=>setAuthInput(a=>({...a,email:e.target.value}))}/></div>
              </>}

              {onboardingRole==="student"&&signupStep===2&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>Set your SAT goals.</h2>
                <p className="hybrid-auth-step-copy">Tell us a little about your SAT journey. Your academic background is optional, and you can edit it later in Profile &amp; Settings.</p>
                <AcademicProfileFields value={academicProfile} onChange={setAcademicProfile} idPrefix="signup" disabled={pending}/>
                <div className="field"><label htmlFor="signup-target">Target SAT score</label>
                  <input id="signup-target" type="number" min={400} max={1600} step={10} required value={targetScore} onChange={e=>setTargetScore(e.target.value)}/></div>
                <div className="platinum-auth-target-scale" aria-hidden="true"><span>400</span><div><i style={{width:Math.max(0,Math.min(100,(Number(targetScore)-400)/1200*100))+"%"}}/></div><span>1600</span></div>
                <div className="field"><label htmlFor="signup-date">Planned SAT date (optional)</label><input id="signup-date" type="date" min={new Date().toISOString().slice(0,10)} max="2100-12-31" value={targetDate} onChange={e=>setTargetDate(e.target.value)}/></div>
                <p className="hybrid-auth-info">Not sure when you'll take the SAT? Leave the date blank and update it in your planner.</p>
                <ReportedBaselineFields enabled={includeBaseline} onEnabled={setIncludeBaseline}
                  value={baselineDraft} onChange={setBaselineDraft} disabled={pending}/>
              </>}
              {onboardingRole==="student"&&signupStep===3&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>Design your study routine.</h2>
                <p className="hybrid-auth-step-copy">Choose realistic study days and time. Your choices will be saved in the student planner.</p>
                <fieldset className="platinum-auth-preferences"><legend>Study days</legend><div className="platinum-auth-days">
                  {STUDY_DAYS.map((day,index)=><button type="button" key={day} aria-pressed={studyDays[index]} onClick={()=>setStudyDays(old=>old.map((selected,i)=>i===index?!selected:selected))}>{day}</button>)}
                </div></fieldset>
                <fieldset className="platinum-auth-preferences"><legend>Minutes per study day</legend><div className="platinum-auth-duration">
                  {[15,30,45,60,90,120,180].map(minutes=><button key={minutes} type="button" aria-pressed={studyMinutes===minutes} onClick={()=>setStudyMinutes(minutes)}>{minutes} min</button>)}
                </div></fieldset>
                <div className="platinum-auth-routine-summary" role="status"><strong>{studyDays.filter(Boolean).length*studyMinutes} min / week</strong><span>{studyDays.filter(Boolean).length} study days × {studyMinutes} minutes</span></div>
                <p className="hybrid-auth-info">After verification, your study planner uses these preferences to prepare a seven-day schedule for you to review and apply. No tasks are scheduled without your approval.</p>
              </>}
              {isWorkspaceChoice && <>
                <h2 id="auth-step-heading" tabIndex={-1}>Choose your student workspace.</h2>
                <p className="hybrid-auth-step-copy">Both layouts use the same SAT study tools. You can switch in Profile &amp; Settings.</p>
                <WorkspaceExperiencePicker value={workspaceExperience} onChange={setWorkspaceExperience} disabled={pending} />
              </>}
              {signupStep===2&&roleGuide&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>{roleGuide.title}</h2>
                <p className="hybrid-auth-step-copy">{roleGuide.lead}</p>
                <ol className="platinum-auth-guide">{roleGuide.items.map(([title,description],index)=><li key={title}><span>{index+1}</span><div><strong>{title}</strong><p>{description}</p></div></li>)}</ol>
                <label className="platinum-auth-review"><input type="checkbox" required checked={roleReviewed} onChange={e=>setRoleReviewed(e.target.checked)}/><span>{roleGuide.confirm}</span></label>
              </>}
              {signupStep===lastStep&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>Secure your account.</h2>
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

              </div>
              </div>
              {error&&<p className="hybrid-auth-error" role="alert">{error}</p>}
              <div className="hybrid-auth-signup-actions">
                {signupStep>0&&<button type="button" className="btn ghost"
                  disabled={pending} onClick={()=>previousStep()}>
                  <ArrowLeft size={15}/> Previous
                </button>}
                <button type="submit" className="btn primary" disabled={authBusy||!cloudEnabled||(signupStep===lastStep&&mailUnavailable)}>
                  {authBusy?"Creating…":signupStep===lastStep?"Create account":"Continue"}
                  <ArrowRight size={16}/>
                </button>
              </div>
            </form>:
            <form onSubmit={submitLogin} className="platinum-login-form">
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
                {authBusy?"Signing in…":"Sign in"} <ArrowRight size={17}/>
              </button>
              <div className="platinum-auth-security"><ShieldCheck size={16} aria-hidden="true"/> Private, permission-based account access</div>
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
