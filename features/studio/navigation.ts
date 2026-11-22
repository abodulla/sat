import {
  BookMarked, BookOpen, Calculator, CalendarDays, Bookmark, Languages, LibraryBig,
  FileCheck2, Lightbulb, ChartColumn, ClipboardList, History, LayoutDashboard,
  MessageCircle, BrainCircuit, School, Settings, ShieldCheck, Target,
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
    {id:"classrooms",label:"My Classrooms",icon:School,keywords:"teachers assignments"},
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
      {id:"admin-users",label:"Manage accounts",icon:School,keywords:"users instructors approvals"},
    ]},
    {label:"ACCOUNT",items:[{id:"settings",label:"Settings",icon:Settings,keywords:"profile"}]},
  ];
  if(role==="instructor")return [
    {label:"TEACH",items:[
      {id:"dashboard",label:"Overview",icon:LayoutDashboard,keywords:"teacher overview"},
      {id:"classrooms",label:"My Classrooms",icon:School,keywords:"assignments quizzes question bank students"},
    ]},
    {label:"ACCOUNT",items:[{id:"settings",label:"Settings",icon:Settings,keywords:"profile"}]},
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
