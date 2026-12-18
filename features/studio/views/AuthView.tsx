"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useLanguage,MenuLanguage} from "@/features/studio/Language";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Building2, CalendarDays, CheckCircle2, Eye, EyeOff,
  GraduationCap, Presentation, Mail, ShieldCheck, Users, Sigma, Target,
} from "lucide-react";
import { Toast } from "@/components/ui/StudioUI";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { PublicThemeToggle } from "@/components/organisms/PublicThemeToggle";
import { PublicAmbientMotion } from "@/components/organisms/PublicAmbientMotion";
import { request } from "@/lib/client/api";
import { validTarget } from "@/lib/domain/scores";
import { validAccountName, type StudentAcademicProfile } from "@/lib/domain/account-profile";
import { StudyRoutinePreview } from "../StudyRoutinePreview";
import { AcademicProfileFields } from "../AcademicProfileFields";
import { ReportedBaselineFields, type BaselineDraft } from "../ReportedBaselineFields";
import { parseReportedSatBaseline } from "@/lib/domain/reported-sat-baseline";
import { localDateKey } from "@/lib/domain/study";
import type { StudentOnboarding } from "@/lib/domain/registration-onboarding";
import type { EmailDeliveryMode } from "@/lib/domain/auth-email";
import type { WorkspaceExperience } from "@/lib/domain/workspace-experience";
import { methods, explanations, validGoals, type SetupInput, type SignupProfile } from "@/lib/domain/account-setup";
import { readProfilePhoto } from "../profilePhoto";
import { SetupProgress } from "../onboarding/SetupProgress";
import { StudentProfileFields } from "../onboarding/StudentProfileFields";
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


const ROLE_OPTIONS = [
  {id:"student",title:"Student",icon:GraduationCap},
  {id:"instructor",title:"Instructor",icon:Presentation},
  {id:"parent",title:"Parent",icon:Users},
  {id:"tutor",title:"Tutor",icon:BookOpen},
] as const;
const FOCUS_OPTIONS = [
  {id:"math",label:"Math",icon:Sigma},
  {id:"rw",label:"Reading and Writing",icon:BookOpen},
] as const;
const ROLE_GUIDES = {
  instructor: { title: "Prepare your teaching workspace.", lead: "Teaching tools become available only after an administrator approves your request.", items: [["Verify your email","Confirm your account and sign in to submit the instructor access request."],["Wait for approval","Your initial account does not have teaching permissions."],["Create a classroom","After approval, set up your class, invite students and prepare assignments."]], confirm:"I understand that instructor access requires approval." },
  parent: { title: "Connect with your learner.", lead: "Your parent account is separate from the student's own SAT workspace.", items: [["Create your parent account","Use your own name and email address."],["Request a connection","After sign-in, use My Children to request an approved link."],["Follow shared progress","View only the information the student has agreed to share."]], confirm:"I understand that learner access requires their permission." },
  center: { title: "Set up your learning center.", lead: "Your center coordinates instructors and approved classrooms, not private student practice.", items: [["Create your center profile","Use the center's display name and an email you control."],["Invite instructors","Instructors must approve the invitation."],["Connect classrooms","Classroom access is approved separately; reports follow those permissions."]], confirm:"I understand that instructor and classroom access require approval." },
} as const;
const STUDY_DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"] as const;

function LocalMailInstructions() {
  const { t: ui } = useInterfaceLanguage();
  return <div className="hybrid-auth-info hybrid-auth-local-mail">
    <strong>{ui("Open your local development message")}</strong>
    <p>{ui("In a second terminal in this project, run:")}</p>
    <code>npm run mail:local -- --email=you@example.com</code>
    <p>{ui("Replace")} <code>you@example.com</code> {ui("with your account email, then open the link shown in the terminal. This mailbox is private to your development computer.")}</p>
  </div>;
}

export function AuthView({
  authMode,setAuthMode,onboardingRole,setOnboardingRole,signin,
  authInput,setAuthInput,authBusy,googleEnabled,cloudEnabled,storageProvider,emailDelivery,toastMessage,
  onBackToHome,
}:AuthProps) {
  const {language,t}=useLanguage();
  const ui=t, pageLanguage=language;
  const [flow,setFlow]=useState<RecoveryFlow>("standard");
  const [signupStep,setSignupStep]=useState(0);
  const [invitation,setInvitation]=useState("");
  useEffect(()=>{
    if(authMode==="register") setInvitation(new URLSearchParams(location.hash.slice(1)).get("invite")??"");
    else setInvitation("");
  },[authMode]);
  const [stepDirection,setStepDirection]=useState<"forward"|"backward">("forward");
  const [academicProfile,setAcademicProfile]=useState<StudentAcademicProfile>({});
  const [includeBaseline,setIncludeBaseline]=useState(false);
  const [baselineDraft,setBaselineDraft]=useState<BaselineDraft>({date:"",rw:"",math:"",source:"Bluebook practice"});
  const [targetScore,setTargetScore]=useState("1450");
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
  const [details,setDetails]=useState({preference:"",qualification:"",coordinator:"",documentation:""});
  const roleDetails = useMemo(()=>({
    ...(onboardingRole!=="student" && details.preference.trim()?{preference:details.preference.trim()}:{}),
    ...(onboardingRole==="instructor" && details.qualification.trim()?{qualification:details.qualification.trim()}:{}),
    ...(onboardingRole==="center" && details.coordinator.trim()?{coordinator:details.coordinator.trim()}:{}),
    ...(onboardingRole==="center" && details.documentation.trim()?{documentation:details.documentation.trim()}:{}),
  }),[onboardingRole,details]);
  const profileField=(key:keyof typeof details,label:string)=><label className="field">{ui(label)} {ui("(optional)")}
    <input maxLength={100} value={details[key]} onChange={e=>setDetails({...details,[key]:e.target.value})}/>
  </label>;
  const [specialty,setSpecialty]=useState("");

  const [tutor,setTutor]=useState(false);
  const [studentProfile,setStudentProfile]=useState<SignupProfile>({focus:["math","rw"]});
  const [photo,setPhoto]=useState("");
  const [resumeStep,setResumeStep]=useState(1);
  const profile = useMemo(()=>onboardingRole==="student" ? studentProfile : onboardingRole==="instructor"&&tutor ? {tutor:true} : {},[onboardingRole,studentProfile,tutor]);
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
      profile:student&&!studentProfile.focus?.length ? {...studentProfile,focus:undefined} : profile,
      role:onboardingRole,step:signupStep===0?resumeStep:signupStep,name:authInput.name,email:authInput.email,
      academicProfile:student?{graduationYear:academicProfile.graduationYear,satExperience:academicProfile.satExperience}:{},
      target:student?targetScore:"1450",date:student?targetDate:"",days:studyDays,minutes:studyMinutes,
      baseline:student&&includeBaseline?{date:baselineDraft.date,rw:baselineDraft.rw,math:baselineDraft.math,source:baselineDraft.source}:undefined,
      workspace:workspaceExperience,reading:student?reading:"",math:student?math:"",
      method:student?method:"",explanation:student?explanation:"",
      organization:onboardingRole==="center"||onboardingRole==="instructor"?organization:"",
      ...roleDetails,
      specialty:onboardingRole==="instructor"?specialty:"",
    });
    if (!saved) {setRemember(false);setError("Tab storage is unavailable. You can continue without saving a draft.");}
  },[remember,authMode,flow,authBusy,onboardingRole,signupStep,authInput.name,authInput.email,academicProfile,targetScore,targetDate,studyDays,studyMinutes,includeBaseline,baselineDraft,workspaceExperience,reading,math,method,explanation,organization,specialty,roleDetails,profile,studentProfile,resumeStep]);

  function resume() {
    const draft=readDraft();
    setSavedDraft(null);
    if(!draft){setError("The draft expired. Start a new registration.");return;}
    setRemember(true);
    setError("");
    setAuthInput({name:draft.name,email:draft.email,password:""});
    setOnboardingRole(draft.role);
    setAcademicProfile({graduationYear:draft.academicProfile.graduationYear,satExperience:draft.academicProfile.satExperience});
    setTargetScore(draft.target);setTargetDate(draft.date);
    setStudyDays(draft.days);setStudyMinutes(draft.minutes);
    setReading(draft.reading);setMath(draft.math);
    setMethod(draft.method);setExplanation(draft.explanation);
    setDetails({preference:draft.preference??"",qualification:draft.qualification??"",coordinator:draft.coordinator??"",documentation:draft.documentation??""});
    setSpecialty(draft.specialty);setOrganization(draft.organization);
    setWorkspaceExperience(eligible && !eligible[draft.workspace] ? eligible.ai?"ai":"dynamic" : draft.workspace);
    setIncludeBaseline(Boolean(draft.baseline));
    if (draft.baseline) setBaselineDraft(draft.baseline);
    setRoleReviewed(false);
    setTutor(draft.role==="instructor" && draft.profile?.tutor===true);
    if(draft.role==="student") setStudentProfile({focus:["math","rw"],...draft.profile});
    setConfirmPassword("");
    setShowPassword(false);
    setPhoto("");
    setSignupStep(0);
    // Restore answers, but collect credentials again before returning to the saved step.
    setResumeStep(draft.profile && validAccountName(draft.name) ? Math.max(1,Math.min(draft.step,3)) : 1);
  }

  async function choosePhoto(file?:File) {
    setError("");
    if(!file){setPhoto("");return;}
    setBusy(true);
    try{setPhoto(await readProfilePhoto(file));}
    catch{setError("Choose a smaller JPG, PNG or WebP image up to 8 MB.");}
    finally{setBusy(false);}
  }

  function chooseRole(option:RoleOption|"tutor"){
    const next=option==="tutor"?"instructor":option;
    if(next!==onboardingRole || tutor!==(option==="tutor")){
      setOnboardingRole(next);
      setTutor(option==="tutor");
      setDetails({preference:"",qualification:"",coordinator:"",documentation:""});
      setSpecialty("");setOrganization("");setRoleReviewed(false);setError("");
    }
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
    setDetails({preference:"",qualification:"",coordinator:"",documentation:""});setOrganization("");setSpecialty("");
    setOnboardingRole("student");setTutor(false);setPhoto("");setResumeStep(1);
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
    const result=await signin(event,undefined,undefined,undefined,undefined,String(new FormData(event.currentTarget).get("authenticator") || ""));
    if(result?.error)setError(result.error);
  }
  function previousStep(target=signupStep-1){
    if(authBusy||busy||target<0||target>=signupStep)return;

    if(target===0){
      setResumeStep(1);
      setConfirmPassword("");
      setAuthInput(old=>({...old,password:""}));
    }
    setStepDirection("backward");setError("");setShowPassword(false);setSignupStep(target);
  }
  async function submitRegistration(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(authBusy||busy)return;
    setError("");
    // The native form constraints apply only to the currently mounted step.
    // Keep the complete draft in React state; never submit from an intermediate step.
    if(signupStep===0 && savedDraft){clearDraft();setSavedDraft(null);}

    if(signupStep===0){
      if(!/^[0-9a-f]{64}$/.test(invitation)){setError("Open your private invitation link to continue.");return;}
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authInput.email.trim())){setError("Enter a valid email address.");return;}
      if(authInput.password.length<8||authInput.password.length>128){setError("Choose a password between 8 and 128 characters.");return;}
      if(authInput.password!==confirmPassword){setError("Your passwords do not match.");return;}
    }
    if(signupStep>=2&&!validAccountName(authInput.name)){setError("Enter a name with 2–60 characters.");return;}
    if(signupStep<3){
      setStepDirection("forward");setShowPassword(false);
      setSignupStep(signupStep===0?resumeStep:signupStep+1);
      setResumeStep(1);
      return;
    }
    const baseline=onboardingRole==="student"&&includeBaseline
      ? parseReportedSatBaseline({...baselineDraft,rw:Number(baselineDraft.rw),math:Number(baselineDraft.math)},localDateKey())
      : null;
    const sectionGoals=reading||math?{rw:Number(reading),math:Number(math)}:undefined;

    if(onboardingRole==="student"){
      if(!studentProfile.focus?.length){setError("Choose at least one area to focus on.");return;}
      if(!validTarget(Number(targetScore))){setError("Choose an SAT target from 400 to 1600 in increments of 10.");return;}
      if(sectionGoals&&!validGoals(sectionGoals,Number(targetScore))){setError("Enter both section goals in steps of 10. Together they must equal your target.");return;}
      if(targetDate && targetDate<localDateKey()){setError("Choose a future SAT date or leave it undecided.");return;}
      if(includeBaseline&&!baseline){setError("Enter a valid previous test date and both section scores (200–800 in increments of 10), or remove the previous result.");return;}
    }
    if(onboardingRole==="student"&&!studyDays.some(Boolean)){setError("Choose at least one study day.");return;}
    if(mailUnavailable){
      setError("Account creation is unavailable until verification delivery is configured.");return;
    }
    const preferences:StudentOnboarding|undefined=onboardingRole==="student"?{...academicProfile,...(photo?{photo}:{}),...(baseline?{reportedBaseline:baseline}:{}),target:Number(targetScore),...(targetDate?{targetDate}:{}),weekdayMinutes:studyDays.map(day=>day?studyMinutes:0)}:undefined;
    if (onboardingRole==="student" && !eligible?.[workspaceExperience]){
      setError("Choose an available workspace under Study preferences.");return;
    }
    if(onboardingRole!=="student" && !roleReviewed){setError("Review the setup requirements before continuing.");return;}
    const setup: SetupInput = onboardingRole==="student" ? {
      profile,sectionGoals,method:method as SetupInput["method"]||undefined,explanation:explanation as SetupInput["explanation"]||undefined,
    } : {
      profile, ...roleDetails,
      ...(onboardingRole==="instructor" && specialty.trim()?{specialty:specialty.trim()}:{}),
      ...((onboardingRole==="instructor"||onboardingRole==="center")&&organization.trim()?{organization:organization.trim()}:{}),
    };
    const result=await signin(event, preferences, onboardingRole === "student" ? workspaceExperience : undefined,setup,invitation);
    if(result?.error){setError(result.error);return;}
    if(result?.verificationRequired){
      setInvitation("");
      window.history.replaceState(null,"","/?entry=login");
      setEmailForReset(result.email??authInput.email);
      setMessageDelivery(result.emailDelivery??emailDelivery);
      setConfirmPassword("");setShowPassword(false);setPhoto("");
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
  const roleGuide=onboardingRole==="student"?null:ROLE_GUIDES[onboardingRole];
  const passwordMatches=confirmPassword.length>0&&authInput.password===confirmPassword;

  const login=flow==="standard"&&!isSignup;
  const accountStep=isSignup&&signupStep===0;
  const nameField=<div className="field"><label htmlFor="auth-name">{onboardingRole==="center"?ui("Learning center name"):ui("Full name")}</label>
    <input id="auth-name" autoComplete={onboardingRole==="center"?"organization":"name"} required minLength={2} maxLength={60}
      placeholder={onboardingRole==="center"?ui("Center display name"):ui("Enter your full name")} value={authInput.name}
      onChange={e=>setAuthInput(a=>({...a,name:e.target.value}))}/></div>;
  const credentials=<>
    <div className="field"><label htmlFor="auth-email">{t("Email")}</label>
      <input id="auth-email" aria-label={t("Email address")} name="username" type="email" autoComplete="username" required maxLength={180}
        placeholder={ui("Enter your email")} value={authInput.email}
        onChange={e=>setAuthInput(a=>({...a,email:e.target.value}))}/></div>
    <div className="field"><label htmlFor="auth-password">{t("Password")}</label>
      <div className="hybrid-auth-password">
        <input id="auth-password" name="password" type={showPassword?"text":"password"}
          autoComplete={isSignup?"new-password":"current-password"} minLength={8} maxLength={128} required
          aria-describedby={isSignup?"password-rules":undefined}
          placeholder={isSignup?ui("Create a password"):ui("Enter your password")} value={authInput.password}
          onChange={e=>setAuthInput(a=>({...a,password:e.target.value}))}/>
        <button type="button" aria-label={t(showPassword?"Hide password":"Show password")}
          onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={20}/>:<Eye size={20}/>}</button>
      </div>
    </div>
  </>;

  return <>
    <div className="public-landing platinum-auth" data-auth-mode={isSignup?"register":recovery?"recovery":"login"}>
      <a className="public-skip" href="#auth-main">{ui("Skip to account form")}</a>
      <header className="platinum-auth-header">
        <a className="hybrid-auth-logo" href="/" aria-label={ui("SAT Studio homepage")} onClick={event=>{
          if(!onBackToHome||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
          event.preventDefault();
          if(pending)return;
          setAuthInput({name:"",email:"",password:""});onBackToHome();
        }}><HybridBrand/></a>
        <div className="platinum-auth-header-actions">
          {isSignup&&<button type="button" className="hybrid-auth-text-link" disabled={pending} onClick={()=>changeMode("login")}>{t("Sign in")}</button>}
          <MenuLanguage/><PublicThemeToggle/>
        </div>
      </header>
      {isSignup&&<SetupProgress step={signupStep} onBack={pending?undefined:previousStep}/>}
      <main className="auth-page hybrid-auth" {...pageLanguage} id="auth-main" tabIndex={-1}>
        {login&&<aside className="auth-showcase">
          <p>{ui("More Than Practice.")}<br/>{ui("A Smarter SAT Journey.")}</p>
          <img src="/auth-laptop.webp" width="1071" height="793" alt={ui("SAT Studio practice dashboard on a laptop")}/>
        </aside>}
        <div className={accountStep?"auth-card auth-account-card":"auth-card"} data-platinum-surface="card" aria-busy={pending}>
          {accountStep&&<div className="auth-graduation"><img src="/auth-graduation.webp" width="977" height="793" alt=""/></div>}
          {flow==="verification-sent"&&<>
            <div className="hybrid-auth-icon"><Mail size={21}/></div>
            <h1>{localDelivery?ui("Verify your local account"):ui("Verify your email")}</h1>
            <p role="status">{successDetail||"A one-time verification link is required before you can sign in."}</p>
            <div className="field">
              <label htmlFor="verification-email">{t("Email address")}</label>
              <input id="verification-email" type="email" autoComplete="email" required
                maxLength={180} placeholder="you@example.com" value={emailForReset}
                onChange={e=>setEmailForReset(e.target.value)}/>
            </div>
            <div className="hybrid-auth-info">
              {ui("Verification links expire after 24 hours and can be used only once. If you did not create this account, you can ignore the message.")}
            </div>
            {localDelivery&&<LocalMailInstructions/>}
            {error&&<p className="hybrid-auth-error" role="alert">{ui(error)}</p>}
            <button type="button" className="btn primary wide" onClick={()=>void resendVerification()}
              disabled={busy||!cloudEnabled||mailUnavailable}>
              {busy?(localDelivery?"Saving…":"Sending…"):ui("Resend verification link")} <ArrowRight size={16}/>
            </button>
            <button type="button" className="hybrid-auth-text-link" disabled={pending} onClick={backToLogin}>
              <ArrowLeft size={15}/> {ui("Back to sign in")}
            </button>
          </>}
          {flow==="verified"&&<>
            <div className="hybrid-auth-icon is-success"><CheckCircle2 size={22}/></div>
            <h1>{ui("Email verified")}</h1>
            <p role="status">{successDetail||"Your email address is verified. You can now sign in."}</p>
            <button type="button" className="btn primary wide" disabled={pending} onClick={backToLogin}>
              {ui("Continue to sign in")} <ArrowRight size={16}/>
            </button>
          </>}
          {flow==="forgot"&&<>
            <div className="hybrid-auth-icon"><Mail size={21}/></div>
            <h1>{ui("Reset your password")}</h1>
            <p>{localDelivery
              ?ui("Enter the email connected to your local SAT Studio account. A single-use recovery link will be saved to the local development mailbox.")
              :ui("Enter the email connected to your SAT Studio account. We'll send a secure, single-use recovery link.")}</p>
            <form onSubmit={requestReset}>
              <div className="field">
                <label htmlFor="recovery-email">{t("Email address")}</label>
                <input id="recovery-email" type="email" autoComplete="email" required
                  maxLength={180} placeholder="you@example.com"
                  value={emailForReset} onChange={e=>setEmailForReset(e.target.value)}/>
              </div>
              {error&&<p className="hybrid-auth-error" role="alert">{ui(error)}</p>}
              <button className="btn primary wide" disabled={busy||!cloudEnabled||mailUnavailable}>
                {busy?ui("Preparing…"):localDelivery?ui("Create recovery link"):ui("Send recovery link")} <ArrowRight size={16}/>
              </button>
            </form>
            <button type="button" className="hybrid-auth-text-link" disabled={pending} onClick={backToLogin}>
              <ArrowLeft size={15}/> {ui("Back to sign in")}
            </button>
          </>}

          {flow==="sent"&&<>
            <div className="hybrid-auth-icon is-success"><Mail size={21}/></div>
            <h1>{localDelivery?ui("Check your local development mailbox"):ui("Check your email")}</h1>
            <p role="status">{successDetail}</p>
            <div className="hybrid-auth-info">
              {ui("Recovery links expire after 15 minutes and can be used only once.")}
              {!localDelivery&&" Check your spam folder if the message isn't visible."}
            </div>
            {localDelivery&&<LocalMailInstructions/>}
            <button type="button" className="btn primary wide" onClick={backToLogin}>
              {ui("Return to sign in")} <ArrowRight size={16}/>
            </button>
          </>}

          {flow==="reset"&&<>
            <div className="hybrid-auth-icon"><ShieldCheck size={21}/></div>
            <h1>{ui("Choose a new password")}</h1>
            <p>{ui("Make a new password for your account. This will invalidate previous sign-in sessions.")}</p>
            <form onSubmit={confirmReset}>
              <div className="field"><label htmlFor="reset-password">{ui("New password")}</label>
                <input id="reset-password" type="password" autoComplete="new-password"
                  required minLength={8} maxLength={128} placeholder={ui("At least 8 characters")}
                  value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></div>
              <div className="field"><label htmlFor="reset-confirm">{ui("Confirm new password")}</label>
                <input id="reset-confirm" type="password" autoComplete="new-password"
                  required minLength={8} maxLength={128} placeholder={ui("Repeat your password")}
                  value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></div>
              {error&&<p className="hybrid-auth-error" role="alert">{ui(error)}</p>}
              <button type="submit" className="btn primary wide" disabled={busy||!cloudEnabled}>
                {busy?ui("Updating…"):ui("Set new password")} <ArrowRight size={16}/>
              </button>
            </form>
            <button type="button" className="hybrid-auth-text-link" disabled={pending} onClick={()=>{
              setResetToken("");setNewPassword("");setConfirmPassword("");setEmailForReset("");setFlow("forgot");setError("");
            }}>{ui("Request another link")}</button>
          </>}

          {flow==="success"&&<>
            <div className="hybrid-auth-icon is-success"><CheckCircle2 size={22}/></div>
            <h1>{ui("Password reset successful")}</h1>
            <p>{ui("Your password has been updated. You can now sign in with your new password.")}</p>
            <div className="hybrid-auth-info">{ui("For security, previous sign-in sessions have been invalidated.")}</div>
            <button type="button" className="btn primary wide" onClick={backToLogin}>
              {ui("Sign in with new password")} <ArrowRight size={16}/>
            </button>
          </>}


          {isSignup&&<form onSubmit={submitRegistration} onInput={()=>setError("")} className="platinum-registration-form">
            <div key={signupStep} className="platinum-registration-panel" data-direction={stepDirection} data-step={signupStep+1}>
              {signupStep===0&&<>
                <h1 id="auth-step-heading" tabIndex={-1}>{ui("Create your account")}</h1>
                <p className="auth-lead">{ui("Get started with a SAT Studio account.")}</p>
                {savedDraft?<div className="hybrid-auth-info">
                  <p>{ui("There’s an unfinished registration in this tab.")}</p>
                  <button type="button" className="btn secondary" onClick={resume}>{ui("Resume registration")}</button>
                  <button type="button" className="btn ghost" onClick={()=>{clearDraft();setSavedDraft(null);}}>{ui("Discard draft")}</button>
                </div>:null}

                <p>{ui("Registration is by invitation only. Use the invited email and role.")}</p>
                {!/^[0-9a-f]{64}$/.test(invitation) && <label className="field">{ui("Private invitation link")}
                  <input type="password" autoComplete="off" placeholder={ui("Paste your invitation link")}
                    onChange={e=>setInvitation(new URLSearchParams(e.target.value.trim().split("#")[1]??"").get("invite")??"")}/>
                </label>}
                {credentials}
                <p id="password-rules" className="platinum-auth-password-checks">
                  <span data-met={authInput.password.length>=8}>{ui("Use at least 8 characters.")}</span>
                  {passwordMatches&&<span data-met="true"><CheckCircle2 size={14}/> {ui("Passwords match")}</span>}
                </p>
                {(authInput.password||confirmPassword)&&
                  <div className="field"><label htmlFor="auth-confirm">{ui("Confirm password")}</label>
                    <input id="auth-confirm" type="password" required minLength={8} maxLength={128}
                      autoComplete="new-password" placeholder={ui("Repeat your password")}
                      value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></div>}
              </>}
              {signupStep===1&&<>
                <h1 id="auth-step-heading" tabIndex={-1}>{ui("Choose your role")}</h1>
                <p className="auth-lead">{ui("Select the account type that best fits you.")}</p>
                <div className="hybrid-auth-role-options">
                  {ROLE_OPTIONS.map(({id,title,icon:Icon})=><button key={id} type="button"
                    disabled={pending} aria-pressed={(tutor?"tutor":onboardingRole)===id}
                    className="hybrid-auth-role-option" onClick={()=>chooseRole(id)}>
                    <Icon size={40} strokeWidth={1.65} aria-hidden="true"/>
                    {ui(title)}
                  </button>)}
                </div>
                <button type="button" className="auth-center-option" aria-pressed={onboardingRole==="center"} onClick={()=>chooseRole("center")}>
                  <Building2 size={17} aria-hidden="true"/>{ui("Learning center")}
                </button>
                {onboardingRole==="instructor"&&<p className="hybrid-auth-info">
                  {ui("Your initial account will be a student account. An instructor access request will be sent to an administrator after you verify your account and sign in. Teaching permissions are not activated until approval.")}
                </p>}
              </>}

              {signupStep===2&&<>
                <h1 id="auth-step-heading" tabIndex={-1}>{ui("Your profile")}</h1>
                <p className="auth-lead">{onboardingRole==="center"?ui("Tell us about your learning center."):ui("Tell us a bit about yourself.")}</p>
                {onboardingRole==="student"?<>
                  <StudentProfileFields profile={studentProfile} onChange={setStudentProfile} photo={photo} onPhoto={choosePhoto} disabled={pending}>
                    {nameField}
                  </StudentProfileFields>
                </>:nameField}
                {(onboardingRole==="instructor"||onboardingRole==="center")&&<div className="field">
                  <label htmlFor="signup-org">{onboardingRole==="center"?ui("Branch or campus"):ui("School or organization")} {ui("(optional)")}</label>
                  <input id="signup-org" maxLength={100} value={organization} onChange={e=>setOrganization(e.target.value)}/>
                </div>}
                {onboardingRole==="instructor"&&<div className="field">
                  <label htmlFor="signup-specialty">{ui("Teaching focus (optional)")}</label>
                  <input id="signup-specialty" maxLength={100} placeholder={ui("e.g. SAT Math")} value={specialty} onChange={e=>setSpecialty(e.target.value)}/>
                </div>}
                {onboardingRole==="instructor"&&<>
                  {profileField("qualification","Teaching qualification or experience")}
                  <p>{ui("Reviewers see your professional details. Leave out ID numbers and private student information.")}</p>
                </>}
                {onboardingRole==="center"&&<>
                  {profileField("coordinator","Staff member responsible for operations")}
                  {profileField("documentation","Accreditation or registration document title")}
                  <p>{ui("Provide a title only. Keep personal records and document numbers private.")}</p>
                </>}
                {onboardingRole!=="student"&&profileField("preference",onboardingRole==="parent"?"Family study goal":onboardingRole==="center"?"Teaching hours and delivery format":"Preferred teaching format")}
                <details className="auth-options">
                  <summary>{onboardingRole==="student"?ui("Academic details and draft options"):ui("Draft options")}</summary>
                  {onboardingRole==="student"&&<AcademicProfileFields value={academicProfile} onChange={setAcademicProfile} idPrefix="signup" disabled={pending}/>}
                  <label className="platinum-auth-review"><input type="checkbox" checked={remember}
                    onChange={e=>{setRemember(e.target.checked);if(!e.target.checked)clearDraft();}}/>
                    <span>{ui("Remember my answers in this tab for 30 minutes, including any scores. Leave off on a shared device. Passwords and photos are never saved here.")}</span>
                  </label>
                </details>
              </>}

              {signupStep===3&&onboardingRole==="student"&&<>
                <h1 id="auth-step-heading" tabIndex={-1}>{ui("Your study goals")}</h1>
                <p className="auth-lead">{ui("Help us personalize your experience.")}</p>
                <div className="field">
                  <label htmlFor="signup-target">{ui("Target score")}</label>
                  <div className="auth-score"><Target aria-hidden="true" size={21}/>
                    <select id="signup-target" required value={targetScore} onChange={e=>setTargetScore(e.target.value)}>
                      {Array.from({length:121},(_,i)=><option key={i}>{400+10*i}</option>)}
                    </select>
                  </div>
                </div>
                <div className="field"><label htmlFor="signup-date">{ui("Test date")}</label>
                  <div className="auth-date">
                    <CalendarDays aria-hidden="true" size={20}/>
                    <input id="signup-date" type="date" min={localDateKey()} max="2100-12-31" value={targetDate} onChange={e=>setTargetDate(e.target.value)}/>
                    {!targetDate&&<span aria-hidden="true">{ui("Select your test date")}</span>}
                  </div>
                  {targetDate&&<button type="button" className="hybrid-auth-text-link" onClick={()=>setTargetDate("")}>{ui("Clear date — I haven’t decided")}</button>}
                </div>
                <fieldset className="signup-focus"><legend>{ui("What do you want to focus on?")}</legend>
                  {FOCUS_OPTIONS.map(({id,label,icon:Icon})=>{
                    const focus=studentProfile.focus??[];
                    return <label key={id}>
                      <input type="checkbox" checked={focus.includes(id)} onChange={e=>{
                        setStudentProfile({...studentProfile,focus:e.target.checked?[...focus,id]:focus.filter(value=>value!==id)});
                      }}/>
                      <Icon aria-hidden="true" size={22}/>{ui(label)}
                    </label>;
                  })}
                </fieldset>
                <details className="auth-options" open={Boolean(reading||math||includeBaseline)||undefined}>
                  <summary>{ui("Section goals and previous scores")}</summary>
                <div className="platinum-auth-target-scale"><span>400</span>
                  <input type="range" className="setup-range" aria-label={ui("Adjust target score")} min={400} max={1600} step={10} value={targetScore || 400} onChange={e=>setTargetScore(e.target.value)}/>
                  <span>1600</span>
                </div>
                  <div className="form-grid">
                    <label className="field">{ui("Reading & Writing goal")}<input type="number" min={200} max={800} step={10} value={reading} onChange={e=>setReading(e.target.value)}/></label>
                    <label className="field">{ui("Math goal")}<input type="number" min={200} max={800} step={10} value={math} onChange={e=>setMath(e.target.value)}/></label>
                  </div>
                  <p>{ui("Both goals must add up to")} {targetScore}{ui(". Leave both blank to skip.")}</p>
                <ReportedBaselineFields enabled={includeBaseline} onEnabled={setIncludeBaseline}
                  value={baselineDraft} onChange={setBaselineDraft} disabled={pending}/>

                </details>
                <details className="auth-options" open={loadFailed||!studyDays.some(Boolean)||Boolean(eligible&&!eligible[workspaceExperience])||undefined}>
                  <summary>{ui("Study preferences and workspace")}</summary>
                <fieldset className="platinum-auth-preferences"><legend>{ui("Study days")}</legend><div className="platinum-auth-days">
                  {STUDY_DAYS.map((day,index)=><button type="button" key={day} aria-pressed={studyDays[index]} onClick={()=>setStudyDays(old=>old.map((selected,i)=>i===index?!selected:selected))}>{ui(day)}</button>)}
                </div></fieldset>
                <fieldset className="platinum-auth-preferences"><legend>{ui("Minutes per study day")}</legend><div className="platinum-auth-duration">
                  {[15,30,45,60,90,120,180].map(minutes=><button key={minutes} type="button" aria-pressed={studyMinutes===minutes} onClick={()=>setStudyMinutes(minutes)}>{minutes} {ui("min")}</button>)}
                </div></fieldset>
                <StudyRoutinePreview days={studyDays} minutes={studyMinutes} target={Number(targetScore)} targetDate={targetDate}/>
                <div className="form-grid">
                  <label className="field">{ui("How I like to learn")}
                    <select value={method} onChange={e=>setMethod(e.target.value)}><option value="">{ui("No preference")}</option>
                      {Object.entries(methods).map(([value,label])=><option key={value} value={value}>{ui(label)}</option>)}
                    </select></label>
                  <label className="field">{ui("Explanations")}
                    <select value={explanation} onChange={e=>setExplanation(e.target.value)}><option value="">{ui("No preference")}</option>
                      {Object.entries(explanations).map(([value,label])=><option key={value} value={value}>{ui(label)}</option>)}
                    </select></label>
                </div>
                <p className="hybrid-auth-step-copy">{ui("Both layouts use the same SAT study tools. You can switch in Profile & Settings.")}</p>
                {loadFailed?<button type="button" className="btn secondary" onClick={()=>setAttempt(n=>n+1)}>{ui("Retry workspace choices")}</button>
                  :eligible?<WorkspaceEligibility.Provider value={eligible}><WorkspaceExperiencePicker value={workspaceExperience} onChange={setWorkspaceExperience} disabled={pending} />
                    {!eligible.ai&&!eligible.dynamic&&<p role="alert">{ui("Student workspaces are currently unavailable.")}</p>}
                  </WorkspaceEligibility.Provider>:<p role="status">{ui("Checking available workspaces…")}</p>}
                </details>
              </>}
              {signupStep===3&&roleGuide&&<>
                <h1 id="auth-step-heading" tabIndex={-1}>{ui(roleGuide.title)}</h1>
                <p className="auth-lead">{ui(roleGuide.lead)}</p>
                <ol className="platinum-auth-guide">{roleGuide.items.map(([title,description],index)=><li key={title}><span>{index+1}</span><div><strong>{ui(title)}</strong><p>{ui(description)}</p></div></li>)}</ol>
                <label className="platinum-auth-review"><input type="checkbox" required checked={roleReviewed} onChange={e=>setRoleReviewed(e.target.checked)}/><span>{ui(roleGuide.confirm)}</span></label>
              </>}

            </div>
            {error&&<p className="hybrid-auth-error" role="alert">{ui(error)}</p>}
            <button type="submit" className="btn primary wide" disabled={pending||!cloudEnabled||(signupStep===3&&(mailUnavailable||onboardingRole==="student"&&!eligible?.[workspaceExperience]))}>
              {authBusy?ui("Creating…"):ui("Continue")}
            </button>
            {signupStep>0&&<button type="button" className="hybrid-auth-text-link auth-previous" disabled={pending} onClick={()=>previousStep()}>
              <ArrowLeft size={15}/> {ui("Previous")}
            </button>}
          </form>}
          {login&&<>
            <div className="auth-tabs">
              <span aria-current="page">{t("Sign in")}</span>
              <button type="button" disabled={pending} onClick={()=>changeMode("register")}>{t("Create account")}</button>
            </div>
            <h1 {...language}>{t("Welcome back")}</h1>
            <p className="auth-lead">{t("Sign in to continue to SAT Studio.")}</p>
            <form {...language} onSubmit={submitLogin} className="platinum-login-form">
              {credentials}
              <details className="auth-options">
                <summary>{t("Administrator sign-in")}</summary>
                <label className="field">{t("Authenticator code")}
                  <input name="authenticator" inputMode="numeric" maxLength={6} autoComplete="one-time-code" />
                </label>
                <p>{t("Use your password and the six digits from your authenticator app.")}</p>
              </details>
              <div className="hybrid-auth-login-links">
                <button type="button" disabled={pending} onClick={()=>{
                  setAuthInput(a=>({...a,password:""}));setFlow("forgot");setEmailForReset(authInput.email);setError("");
                }}>{t("Forgot password?")}</button>
              </div>
              {error&&<p className="hybrid-auth-error" role="alert">{ui(error)}</p>}
              <button type="submit" className="btn primary wide" disabled={authBusy||!cloudEnabled}>
                {t(authBusy?"Signing in…":"Sign in")}
              </button>
              {googleEnabled&&<GoogleAccess disabled={pending||!cloudEnabled}/>}

            </form>
          </>}
        </div>
      </main>
      <footer className="platinum-auth-footer">
          {cloudEnabled&&mailUnavailable&&(isSignup||flow==="forgot"||flow==="verification-sent")&&
            <p className="hybrid-auth-error" role="status">
              {storageProvider==="local-file-dev"
                ?ui("Email delivery is unavailable for this development server. Check the local email settings in docs/LOCAL-DEVELOPMENT.md, then restart the server.")
                :ui("Verification and recovery email is temporarily unavailable.")}
            </p>}
          {storageProvider==="local-file-dev"&&
            <p className="hybrid-auth-notice" role="status">
              {ui("Local accounts and learning records are saved on this computer.")}
              {emailDelivery==="local-outbox"&&" Verification and recovery messages stay in the local development mailbox. No email is sent."}
              {emailDelivery==="resend"&&" Verification and recovery messages use your configured email provider."}
            </p>}
          {!cloudEnabled&&<p className="hybrid-auth-error" role="status">
            {ui("Private accounts are unavailable until secure storage is configured.")}
          </p>}

        <div className="auth-support">
          {login&&<button type="button" disabled={pending} onClick={()=>{
            setAuthInput(a=>({...a,password:""}));setFlow("verification-sent");setEmailForReset(authInput.email);
            setSuccessDetail("Request a new one-time verification link for your account.");setError("");
          }}>{ui("Resend verification email")}</button>}
          <a href="/help">{ui("Help & guides")}</a>
          <a href="/help#accounts">{ui("Account help")}</a>
          <a href="/help#contact-support">{ui("Support options")}</a>
          <nav aria-label={ui("Account policies")}><a href="/privacy">{ui("Privacy")}</a><a href="/terms">{ui("Terms of service")}</a></nav>
        </div>
        <p>{ui("SAT Studio is independent SAT preparation software, not affiliated with or endorsed by College Board.")}</p>
        <PublicAmbientMotion/>
      </footer>
      {toastMessage&&(!toastMessage.error||toastMessage.message!==error)&&<Toast {...toastMessage}/>}
    </div>
  </>;
}
