import {
  BookMarked, BookOpen, Calculator, CalendarDays, Bookmark, Languages, LibraryBig,
  FileCheck2, Lightbulb, ChartColumn, ClipboardList, History, LayoutDashboard,
  MessageCircle, BrainCircuit, School, Settings, ShieldCheck, Target, Users,
  CalendarCheck, ClipboardCheck, BarChart3, ListChecks, Library, UserCheck, Activity, LockKeyhole,
  Building2, UserRoundCheck, HeartHandshake, UserRoundPlus, BookUser, ChartPie,
  type LucideIcon,
} from "lucide-react";
import type { Page } from "./model";
import type { AccountRole } from "@/lib/roles";

export type ExamWorkspace = "sat";
export type NavigationItem = { id: Page; label: string; icon: LucideIcon; keywords?: string };
export type NavigationGroup = { label: string; items: readonly NavigationItem[] };

/** The approved Hybrid navigation points to existing, working SAT features. */
export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  {label:"LEARN",items:[
    {id:"dashboard",label:"Overview",icon:LayoutDashboard,keywords:"home scores"},
    {id:"exams",label:"SAT Exams",icon:FileCheck2,keywords:"SAT 98 questions full test"},
    {id:"practice",label:"Practice & Question Bank",icon:BookOpen,keywords:"SAT questions drills"},
    {id:"mistakes",label:"Mistake-to-Mastery",icon:BookMarked,keywords:"incorrect missed notebook"},
    {id:"tutor",label:"AI Study Tutor",icon:MessageCircle,keywords:"explanations"},
    {id:"concepts",label:"Lessons & Masterclasses",icon:LibraryBig,keywords:"grammar mathematics lessons"},
    {id:"vocabulary",label:"Vocabulary Studio",icon:Languages,keywords:"flashcards words"},
  ]},
  {label:"ORGANIZE",items:[
    {id:"plan",label:"Study Planner",icon:ClipboardList,keywords:"tasks goals"},
    {id:"calendar",label:"Calendar",icon:CalendarDays,keywords:"schedule deadlines"},
    {id:"classrooms",label:"My Classrooms",icon:School,keywords:"teachers enrollment"},
    {id:"student-assignments",label:"My Assignments",icon:ClipboardCheck,keywords:"classroom due quiz homework submission feedback"},
    {id:"student-parent-access",label:"Parent Connections",icon:HeartHandshake,keywords:"approve revoke parent consent"},
    {id:"daily",label:"Today's Study Plan",icon:Target,keywords:"recommendations"},
  ]},
  {label:"INSIGHTS",items:[
    {id:"insights",label:"My Analytics",icon:ChartColumn,keywords:"progress"},
    {id:"history",label:"Test History",icon:History,keywords:"scores"},
    {id:"methodology",label:"SAT Resources",icon:Lightbulb,keywords:"study methodology"},
  ]},
  {label:"TOOLS",items:[
    {id:"bookmarks",label:"Saved Questions",icon:Bookmark,keywords:"review"},
    {id:"agent",label:"AI Study Agent",icon:BrainCircuit,keywords:"personalized tutoring"},
    {id:"calculator",label:"Math Graphing Lab",icon:Calculator,keywords:"math graphs"},
    {id:"settings",label:"Settings",icon:Settings,keywords:"profile account"},
  ]},
];
export const NAVIGATION_ITEMS = NAVIGATION_GROUPS.flatMap(group=>group.items);
export const PAGE_LABELS:Record<Page,string>={
  dashboard:"Overview","admin-users":"Manage accounts",
  "admin-approvals":"Staff Approvals","admin-activity":"Permission Activity",
  "admin-security":"Security Center","instructor-students":"My Students",
  "instructor-assignments":"Assignments & Quizzes",
  "instructor-question-bank":"Question Bank Builder",
  "instructor-gradebook":"Gradebook & Feedback",
  "instructor-analytics":"Class Analytics","instructor-calendar":"Sessions & Calendar",
  "student-assignments":"My Assignments",
  "student-parent-access":"Parent Connections",
  "parent-children":"My Children",
  "parent-progress":"Child Progress",
  "parent-calendar":"Study Calendar",
  "center-instructors":"Instructors",
  "center-classrooms":"Center Classrooms",
  "center-performance":"Center Performance",
  "center-calendar":"Center Calendar",
  "instructor-centers":"Center Invitations",
  practice:"Practice & Question Bank",history:"Test History",
  plan:"Study Planner",settings:"Settings","add-test":"Log a test",
  classrooms:"My Classrooms",mistakes:"Mistake-to-Mastery",insights:"My Analytics",
  daily:"Today's Study Plan",tutor:"AI Study Tutor",agent:"AI Study Agent",
  calculator:"Math Graphing Lab",calendar:"Calendar",bookmarks:"Saved Questions",
  vocabulary:"Vocabulary Studio",concepts:"Lessons & Masterclasses",
  exams:"SAT Exams",methodology:"SAT Resources",
};
/** Presentation labels do not grant access: authorization remains server-side. */
export function navigationForRole(
  role:AccountRole|null, workspace:ExamWorkspace|null="sat",
):readonly NavigationGroup[]{
  void workspace;
  if(role==="admin")return [
    {label:"ADMINISTRATION",items:[
      {id:"dashboard",label:"Overview",icon:ShieldCheck,keywords:"admin health"},
      {id:"admin-users",label:"Manage accounts",icon:Users,keywords:"users directory"},
      {id:"admin-approvals",label:"Staff Approvals",icon:UserCheck,keywords:"approve instructors administrators"},
      {id:"admin-activity",label:"Permission Activity",icon:Activity,keywords:"audit changes history"},
      {id:"admin-security",label:"Security Center",icon:LockKeyhole,keywords:"services privacy status"},
    ]},
    {label:"ACCOUNT",items:[{id:"settings",label:"Settings",icon:Settings,keywords:"profile"}]},
  ];
  if(role==="instructor")return [
    {label:"TEACH",items:[
      {id:"dashboard",label:"Overview",icon:LayoutDashboard,keywords:"teacher overview"},
      {id:"classrooms",label:"My Classrooms",icon:School,keywords:"create join approvals"},
      {id:"instructor-students",label:"My Students",icon:Users,keywords:"members rosters enrollment"},
      {id:"instructor-assignments",label:"Assignments & Quizzes",icon:ClipboardCheck,keywords:"homework quizzes"},
      {id:"instructor-question-bank",label:"Question Bank Builder",icon:Library,keywords:"questions publish original"},
      {id:"instructor-gradebook",label:"Gradebook & Feedback",icon:ListChecks,keywords:"submissions grading"},
      {id:"instructor-analytics",label:"Class Analytics",icon:BarChart3,keywords:"performance learning"},
      {id:"instructor-calendar",label:"Sessions & Calendar",icon:CalendarCheck,keywords:"schedule events"},
      {id:"instructor-centers",label:"Center Invitations",icon:Building2,keywords:"accept decline center access"},
    ]},
    {label:"ACCOUNT",items:[{id:"settings",label:"Settings",icon:Settings,keywords:"profile"}]},
  ];
  if(role==="parent")return [
    {label:"FAMILY",items:[
      {id:"dashboard",label:"Overview",icon:LayoutDashboard,keywords:"home children"},
      {id:"parent-children",label:"My Children",icon:BookUser,keywords:"link invitations approval"},
      {id:"parent-progress",label:"Child Progress",icon:ChartPie,keywords:"practice tests accuracy"},
      {id:"parent-calendar",label:"Study Calendar",icon:CalendarDays,keywords:"scheduled tasks"},
    ]},
    {label:"ACCOUNT",items:[{id:"settings",label:"Settings",icon:Settings}]},
  ];
  if(role==="center")return [
    {label:"CENTER MANAGEMENT",items:[
      {id:"dashboard",label:"Overview",icon:LayoutDashboard,keywords:"organization"},
      {id:"center-instructors",label:"Instructors",icon:UserRoundPlus,keywords:"invite teacher instructor"},
      {id:"center-classrooms",label:"Center Classrooms",icon:School,keywords:"classrooms"},
      {id:"center-performance",label:"Center Performance",icon:BarChart3,keywords:"submissions aggregate"},
      {id:"center-calendar",label:"Center Calendar",icon:CalendarDays,keywords:"sessions lessons events"},
    ]},
    {label:"ACCOUNT",items:[{id:"settings",label:"Settings",icon:Settings}]},
  ];
  return NAVIGATION_GROUPS;
}
export function searchNavigation(
  query:string, role:AccountRole|null=null,workspace:ExamWorkspace|null="sat",
):NavigationItem[]{
  const entries=navigationForRole(role,workspace).flatMap(group=>group.items);
  const q=query.trim().toLocaleLowerCase();
  if(!q)return [...entries];
  return entries.filter(item=>
    [item.label,item.id,item.keywords??""].some(text=>text.toLocaleLowerCase().includes(q)));
}

/** Role menus improve discovery. The API still enforces every permission. */
export function mayOpenPage(role:AccountRole|null,page:Page):boolean{
  if(role==="admin")return navigationForRole("admin").some(group=>group.items.some(item=>item.id===page));
  if(role==="instructor")return navigationForRole("instructor").some(group=>group.items.some(item=>item.id===page));
  if(role==="parent")return navigationForRole("parent").some(group=>group.items.some(item=>item.id===page));
  if(role==="center")return navigationForRole("center").some(group=>group.items.some(item=>item.id===page));
  return page==="add-test" || navigationForRole("student").some(group=>group.items.some(item=>item.id===page));
}
