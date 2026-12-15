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
import { methods, explanations, validGoals, type SetupInput } from "@/lib/domain/account-setup";
import { GoogleAccess } from "../onboarding/GoogleAccess";
import { clearDraft, readDraft, saveDraft, type RegistrationDraft } from "../onboarding/registrationDraft";
import { WorkspaceExperiencePicker, WorkspaceEligibility } from "../WorkspaceExperiencePicker";
import type { StudioViewProps } from "../useStudioController";

type AuthProps = Pick<StudioViewProps,
  "authMode" | "setAuthMode" | "onboardingRole" | "setOnboardingRole" |
  "signin" | "authInput" | "setAuthInput" | "authBusy" |
  "googleEnabled" | "cloudEnabled" | "storageProvider" | "emailDelivery" | "toastMessage"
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
  authInput,setAuthInput,authBusy,googleEnabled,cloudEnabled,storageProvider,emailDelivery,toastMessage,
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
  const [reading,setReading]=useState("");
  const [math,setMath]=useState("");
  const [method,setMethod]=useState("");
  const [explanation,setExplanation]=useState("");
  const [organization,setOrganization]=useState("");
  const [specialty,setSpecialty]=useState("");
  const [pinned,setPinned]=useState(false);
  const [remember,setRemember]=useState(false);
  const [savedDraft,setSavedDraft]=useState<RegistrationDraft|null>(null);
  const [eligible,setEligible]=useState<Record<WorkspaceExperience,boolean>>();
  const [loadFailed,setLoadFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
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
    if (authMode!=="register" || flow!=="standard") return;
    setSavedDraft(readDraft());
    if (new URLSearchParams(location.search).get("entry")!=="register")
      history.replaceState(null,"","/?entry=register");
  },[authMode,flow]);

  useEffect(()=>{
    if (authMode!=="register" || flow!=="standard") return;
    const header=document.querySelector(".platinum-auth-header");
    if (!header) return;
    const measure=()=>setPinned(header.getBoundingClientRect().bottom<=0);
    measure();
    window.addEventListener("scroll",measure,{passive:true});
    return ()=>window.removeEventListener("scroll",measure);
  },[authMode,flow]);

  useEffect(()=>{
    if (authMode!=="register" || onboardingRole!=="student" || flow!=="standard" || !cloudEnabled) return;
    let live=true;
    setLoadFailed(false);
    void request<Record<WorkspaceExperience,boolean>>("/api/auth/setup","GET",undefined,{timeoutMs:10000})
      .then(next=>{
        if(!live)return;
        setEligible(next);
        setWorkspaceExperience(old=>next[old]?old:next.ai?"ai":"dynamic");
      }).catch(()=>{if(live)setLoadFailed(true);});
    return ()=>{live=false;};
  },[authMode,onboardingRole,flow,cloudEnabled,attempt]);

  useEffect(()=>{
    if (!remember || authMode!=="register" || flow!=="standard" || authBusy) return;
    const student=onboardingRole==="student";
    const saved=saveDraft({
      role:onboardingRole,step:signupStep,name:authInput.name,email:authInput.email,
      academicProfile:student?{graduationYear:academicProfile.graduationYear,satExperience:academicProfile.satExperience}:{},
      target:student?targetScore:"1500",date:student?targetDate:"",days:studyDays,minutes:studyMinutes,
      baseline:student&&includeBaseline?{date:baselineDraft.date,rw:baselineDraft.rw,math:baselineDraft.math,source:baselineDraft.source}:undefined,
      workspace:workspaceExperience,reading:student?reading:"",math:student?math:"",
      method:student?method:"",explanation:student?explanation:"",
      organization:onboardingRole==="center"||onboardingRole==="instructor"?organization:"",
      specialty:onboardingRole==="instructor"?specialty:"",
    });
    if (!saved) {setRemember(false);setError("Tab storage is unavailable. You can continue without saving a draft.");}
  },[remember,authMode,flow,authBusy,onboardingRole,signupStep,authInput.name,authInput.email,academicProfile,targetScore,targetDate,studyDays,studyMinutes,includeBaseline,baselineDraft,workspaceExperience,reading,math,method,explanation,organization,specialty]);

  function resume() {
    const draft=readDraft();
    setSavedDraft(null);
    if(!draft){setError("The draft expired. Start a new registration.");return;}
    setRemember(true);
    setAuthInput({name:draft.name,email:draft.email,password:""});
    setOnboardingRole(draft.role);
    setAcademicProfile(draft.academicProfile);
    setTargetScore(draft.target);setTargetDate(draft.date);
    setStudyDays(draft.days);setStudyMinutes(draft.minutes);
    setReading(draft.reading);setMath(draft.math);
    setMethod(draft.method);setExplanation(draft.explanation);
    setSpecialty(draft.specialty);setOrganization(draft.organization);
    setWorkspaceExperience(eligible && !eligible[draft.workspace] ? eligible.ai?"ai":"dynamic" : draft.workspace);
    setIncludeBaseline(Boolean(draft.baseline));
    if (draft.baseline) setBaselineDraft(draft.baseline);
    setRoleReviewed(false);
    setSignupStep(draft.role==="student"?draft.step:Math.min(draft.step,2));
  }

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
    if(params.get("google")==="failed"){
      setError("Google sign-in didn’t finish. Use your password or try a linked Google account.");
      window.history.replaceState(null,"","/?entry=login");
    }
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
    clearDraft();setRemember(false);setSavedDraft(null);
    window.history.replaceState(null,"","/?entry="+next);
    setAuthMode(next);setFlow("standard");setStepDirection("forward");setSignupStep(0);setError("");setShowPassword(false);
    setSuccessDetail("");
    setConfirmPassword("");
    setAuthInput({name:"",email:"",password:""});
    setOnboardingRole("student");
    setMessageDelivery(null);
  }
  function backToLogin(){
    if(busy||authBusy)return;
    window.history.replaceState(null,"","/?entry=login");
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
    setError("");setSuccessDetail("");setBusy(true);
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
    setConfirmPassword("");
    setAuthInput(old=>({...old,password:""}));
    setStepDirection("backward");setError("");setShowPassword(false);setSignupStep(target);
  }
  async function submitRegistration(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(authBusy||busy)return;
    setError("");
    // The native form constraints apply only to the currently mounted step.
    // Keep the complete draft in React state; never submit from an intermediate step.
    if(signupStep===0 && savedDraft){clearDraft();setSavedDraft(null);}
    if(signupStep===1){
      if(!validAccountName(authInput.name)){setError("Enter a name with 2–60 characters.");return;}
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authInput.email.trim())){setError("Enter a valid email address.");return;}
    }
    const baseline=onboardingRole==="student"&&includeBaseline
      ? parseReportedSatBaseline({...baselineDraft,rw:Number(baselineDraft.rw),math:Number(baselineDraft.math)},localDateKey())
      : null;
    const sectionGoals=reading||math?{rw:Number(reading),math:Number(math)}:undefined;
    if(onboardingRole==="student"&&(signupStep===2||signupStep===ROLE_STEPS.student.length-1)){
      if(!validTarget(Number(targetScore))){setError("Choose an SAT target from 400 to 1600 in increments of 10.");return;}
      if(sectionGoals&&!validGoals(sectionGoals,Number(targetScore))){setError("Enter both section goals in steps of 10. Together they must equal your target.");return;}
      if(targetDate && targetDate<localDateKey()){setError("Choose a future SAT date or leave it undecided.");return;}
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
    if (onboardingRole==="student" && !eligible?.[workspaceExperience]){
      setError("Return to Layout and choose an available workspace.");return;
    }
    if(onboardingRole!=="student" && !roleReviewed){setError("Review the setup requirements before continuing.");return;}
    const setup: SetupInput = onboardingRole==="student" ? {
      sectionGoals,method:method as SetupInput["method"]||undefined,explanation:explanation as SetupInput["explanation"]||undefined,
    } : {
      ...(onboardingRole==="instructor" && specialty.trim()?{specialty:specialty.trim()}:{}),
      ...((onboardingRole==="instructor"||onboardingRole==="center")&&organization.trim()?{organization:organization.trim()}:{}),
    };
    const result=await signin(event, preferences, onboardingRole === "student" ? workspaceExperience : undefined,setup);
    if(result?.error){setError(result.error);return;}
    if(result?.verificationRequired){
      setEmailForReset(result.email??authInput.email);
      setMessageDelivery(result.emailDelivery??emailDelivery);
      setConfirmPassword("");setShowPassword(false);
      setRemember(false);
      setSuccessDetail(result.emailDelivery==="local-outbox"
        ?"For new accounts, check for a link saved to the local development mailbox. No email was sent. Already registered? Sign in or reset your password."
        :"For new accounts, check your inbox and spam folder for a verification link. If it doesn’t arrive, request another. Already registered? Sign in or reset your password.");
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
      {isSignup&&<nav className="platinum-auth-stepbar" data-pinned={pinned} aria-label="Account creation progress" data-step={signupStep+1} data-count={signupSteps.length}>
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
          {onBackToHome&&<button type="button" className="hybrid-auth-back" disabled={pending} onClick={()=>{setAuthInput(old=>({...old,name:"",email:"",password:""}));onBackToHome();}}>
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
            <button type="button" className="hybrid-auth-text-link" disabled={pending} onClick={()=>{
              setResetToken("");setNewPassword("");setConfirmPassword("");setEmailForReset("");setFlow("forgot");setError("");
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
            {isSignup?<form onSubmit={submitRegistration} onInput={()=>setError("")} className="platinum-registration-form">
              <div className="platinum-registration-viewport">
              <div key={signupStep} className="platinum-registration-panel" data-direction={stepDirection} data-step={signupStep+1}
                data-layout-choice={isWorkspaceChoice ? "" : undefined}>
              {signupStep===0&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>Choose your account type.</h2>
                {savedDraft?<div className="hybrid-auth-info">
                  <p>There’s an unfinished registration in this tab.</p>
                  <button type="button" className="btn secondary" onClick={resume}>Resume registration</button>
                  <button type="button" className="btn ghost" onClick={()=>{clearDraft();setSavedDraft(null);}}>Discard draft</button>
                </div>:<p className="hybrid-auth-step-copy">How will you use SAT Studio?</p>}
                <div className="hybrid-auth-role-options">
                  {ROLE_OPTIONS.map(role=><button key={role.id} type="button"
                    disabled={!role.available||pending} aria-pressed={onboardingRole===role.id}
                    className={`hybrid-auth-role-option ${onboardingRole===role.id?"is-selected":""}`}
                    onClick={()=>{if(role.id!==onboardingRole){setOnboardingRole(role.id);setSpecialty("");setOrganization("");setRoleReviewed(false);setError("");}}}>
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
                  <input id="auth-name" autoComplete={onboardingRole==="center"?"organization":"name"} required minLength={2} maxLength={60}
                    placeholder={onboardingRole==="center"?"Center display name":"Full name"} value={authInput.name}
                    onChange={e=>setAuthInput(a=>({...a,name:e.target.value}))}/></div>
                <div className="field"><label htmlFor="auth-email">Email address</label>
                  <input id="auth-email" name="username" type="email" autoComplete="username" required maxLength={180}
                    placeholder="you@example.com" value={authInput.email}
                    onChange={e=>setAuthInput(a=>({...a,email:e.target.value}))}/></div>
                {(onboardingRole==="instructor"||onboardingRole==="center")&&<div className="field">
                  <label htmlFor="signup-org">{onboardingRole==="center"?"Branch or campus":"School or organization"} (optional)</label>
                  <input id="signup-org" maxLength={100} value={organization} onChange={e=>setOrganization(e.target.value)}/>
                </div>}
                {onboardingRole==="instructor"&&<div className="field">
                  <label htmlFor="signup-specialty">Teaching focus (optional)</label>
                  <input id="signup-specialty" maxLength={100} placeholder="e.g. SAT Math" value={specialty} onChange={e=>setSpecialty(e.target.value)}/>
                </div>}
                <label className="platinum-auth-review"><input type="checkbox" checked={remember}
                  onChange={e=>{setRemember(e.target.checked);if(!e.target.checked)clearDraft();}}/>
                  <span>Remember my answers in this tab for 30 minutes, including any scores. Leave off on a shared device. Passwords are never saved here.</span>
                </label>
              </>}

              {onboardingRole==="student"&&signupStep===2&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>Set your SAT goals.</h2>
                <p className="hybrid-auth-step-copy">Only your target is required. Update your goals later in Profile &amp; Settings.</p>
                <AcademicProfileFields value={academicProfile} onChange={setAcademicProfile} idPrefix="signup" disabled={pending}/>
                <div className="field"><label htmlFor="signup-target">Target SAT score</label>
                  <input id="signup-target" type="number" min={400} max={1600} step={10} required value={targetScore} onChange={e=>setTargetScore(e.target.value)}/></div>
                <div className="platinum-auth-target-scale"><span>400</span>
                  <input type="range" className="setup-range" aria-label="Adjust target score" min={400} max={1600} step={10} value={targetScore || 400} onChange={e=>setTargetScore(e.target.value)}/>
                  <span>1600</span>
                </div>
                <details className="setup-import" open={Boolean(reading||math)||undefined}>
                  <summary>Section goals (optional)</summary>
                  <div className="form-grid">
                    <label className="field">Reading &amp; Writing goal<input type="number" min={200} max={800} step={10} value={reading} onChange={e=>setReading(e.target.value)}/></label>
                    <label className="field">Math goal<input type="number" min={200} max={800} step={10} value={math} onChange={e=>setMath(e.target.value)}/></label>
                  </div>
                  <p>Both goals must add up to {targetScore}. Leave both blank to skip.</p>
                </details>
                <div className="field"><label htmlFor="signup-date">Planned SAT date (optional)</label><input id="signup-date" type="date" min={localDateKey()} max="2100-12-31" value={targetDate} onChange={e=>setTargetDate(e.target.value)}/></div>
                <button type="button" className="hybrid-auth-text-link" aria-pressed={!targetDate} onClick={()=>setTargetDate("")}>{targetDate?"Clear date — I haven’t decided":"Date undecided"}</button>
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
                <div className="form-grid">
                  <label className="field">How I like to learn
                    <select value={method} onChange={e=>setMethod(e.target.value)}><option value="">No preference</option>
                      {Object.entries(methods).map(([value,label])=><option key={value} value={value}>{label}</option>)}
                    </select></label>
                  <label className="field">Explanations
                    <select value={explanation} onChange={e=>setExplanation(e.target.value)}><option value="">No preference</option>
                      {Object.entries(explanations).map(([value,label])=><option key={value} value={value}>{label}</option>)}
                    </select></label>
                </div>
                <p className="hybrid-auth-info">After verification, your study planner uses these preferences to prepare a seven-day schedule for you to review and apply. No tasks are scheduled without your approval.</p>
              </>}
              {isWorkspaceChoice && <>
                <h2 id="auth-step-heading" tabIndex={-1}>Choose your student workspace.</h2>
                <p className="hybrid-auth-step-copy">Both layouts use the same SAT study tools. You can switch in Profile &amp; Settings.</p>
                {loadFailed?<button type="button" className="btn secondary" onClick={()=>setAttempt(n=>n+1)}>Retry workspace choices</button>
                  :eligible?<WorkspaceEligibility.Provider value={eligible}><WorkspaceExperiencePicker value={workspaceExperience} onChange={setWorkspaceExperience} disabled={pending} />
                    {!eligible.ai&&!eligible.dynamic&&<p role="alert">Student workspaces are currently unavailable.</p>}
                  </WorkspaceEligibility.Provider>:<p role="status">Checking available workspaces…</p>}
              </>}
              {signupStep===2&&roleGuide&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>{roleGuide.title}</h2>
                <p className="hybrid-auth-step-copy">{roleGuide.lead}</p>
                <ol className="platinum-auth-guide">{roleGuide.items.map(([title,description],index)=><li key={title}><span>{index+1}</span><div><strong>{title}</strong><p>{description}</p></div></li>)}</ol>
                <label className="platinum-auth-review"><input type="checkbox" required checked={roleReviewed} onChange={e=>setRoleReviewed(e.target.checked)}/><span>{roleGuide.confirm}</span></label>
              </>}
              {signupStep===lastStep&&<>
                <h2 id="auth-step-heading" tabIndex={-1}>Secure your account.</h2>
                <p className="hybrid-auth-step-copy">Choose a unique password for {authInput.email}.</p>
                <input type="email" name="username" autoComplete="username" className="platinum-auth-sr-only" tabIndex={-1} readOnly value={authInput.email} aria-label="Account email"/>
                <div className="field"><label htmlFor="auth-password">Password</label>
                  <div className="hybrid-auth-password">
                    <input id="auth-password" name="password" type={showPassword?"text":"password"}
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
              {onboardingRole==="student"&&signupStep===3&&eligible?.[workspaceExperience]&&studyDays.some(Boolean)&&
                <button type="button" className="hybrid-auth-text-link" disabled={pending} onClick={()=>{setStepDirection("forward");setError("");setSignupStep(lastStep);}}>
                  Keep this routine and use {workspaceExperience==="ai"?"AI":"Dynamic"} Workspace
                </button>}
              <div className="hybrid-auth-signup-actions">
                {signupStep>0&&<button type="button" className="btn ghost"
                  disabled={pending} onClick={()=>previousStep()}>
                  <ArrowLeft size={15}/> Previous
                </button>}
                <button type="submit" className="btn primary" disabled={pending||!cloudEnabled||(signupStep===lastStep&&mailUnavailable)||(isWorkspaceChoice&&!eligible?.[workspaceExperience])}>
                  {authBusy?"Creating…":signupStep===lastStep?"Create account":"Continue"}
                  <ArrowRight size={16}/>
                </button>
              </div>
            </form>:
            <form onSubmit={submitLogin} className="platinum-login-form">
              <div className="field"><label htmlFor="auth-email">Email address</label>
                <input id="auth-email" name="username" type="email" autoComplete="username" required maxLength={180}
                  placeholder="you@example.com" value={authInput.email}
                  onChange={e=>setAuthInput(a=>({...a,email:e.target.value}))}/></div>
              <div className="field"><label htmlFor="auth-password">Password</label>
                <div className="hybrid-auth-password">
                  <input id="auth-password" name="password" type={showPassword?"text":"password"}
                    autoComplete="current-password" minLength={8} maxLength={128} required
                    placeholder="Enter your password" value={authInput.password}
                    onChange={e=>setAuthInput(a=>({...a,password:e.target.value}))}/>
                  <button type="button" aria-label={showPassword?"Hide password":"Show password"}
                    onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button>
                </div></div>
              <div className="hybrid-auth-login-links">
                <button type="button" disabled={pending} onClick={()=>{
                  setAuthInput(a=>({...a,password:""}));setFlow("forgot");setEmailForReset(authInput.email);setError("");
                }}>Forgot password?</button>
                <button type="button" disabled={pending} onClick={()=>{
                  setAuthInput(a=>({...a,password:""}));setFlow("verification-sent");setEmailForReset(authInput.email);
                  setSuccessDetail("Request a new one-time verification link for your account.");
                  setError("");
                }}>Resend verification email</button>
              </div>
              {error&&<p className="hybrid-auth-error" role="alert">{error}</p>}
              <button type="submit" className="btn primary wide" disabled={authBusy||!cloudEnabled}>
                {authBusy?"Signing in…":"Sign in"} <ArrowRight size={17}/>
              </button>
              {googleEnabled&&<GoogleAccess disabled={pending||!cloudEnabled}/>}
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
            <a className="hybrid-auth-text-link" href="/help#contact-support">Support options</a></p>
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
