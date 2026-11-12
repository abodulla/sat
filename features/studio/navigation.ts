import {
  BookMarked, BookOpen, Calculator, CalendarDays, Bookmark, Languages,
  LibraryBig, FileCheck2, Lightbulb, ChartColumn, ClipboardList, History,
  LayoutDashboard, MessageCircle, BrainCircuit, School, Settings, ShieldCheck, Target,
  type LucideIcon,
} from "lucide-react";
import type { Page } from "./model";
export type ExamWorkspace = "sat" | "est-i" | "act";
import type { AccountRole } from "@/lib/roles";

export type NavigationItem = {id:Page; label:string; icon:LucideIcon; keywords?:string};
export type NavigationGroup = {label:string; items:readonly NavigationItem[]};

export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  { label:"WORKSPACE", items:[
    {id:"choose-exam",label:"Switch Exam",icon:LayoutDashboard,keywords:"choose exam SAT EST ACT"},
    {id:"dashboard",label:"Overview",icon:LayoutDashboard,keywords:"home scores"},
    {id:"classrooms",label:"Classrooms",icon:School,keywords:"teachers assignments"},
    {id:"settings",label:"Settings",icon:Settings,keywords:"profile account"},
  ]},
  { label:"EXAM TRACKS", items:[
    {id:"exams",label:"SAT Exams",icon:FileCheck2,keywords:"SAT 98 questions full test"},
    {id:"est-i",label:"EST I Exams",icon:BookOpen,keywords:"EST literacy math timed exams"},
    {id:"act",label:"ACT Exams",icon:FileCheck2,keywords:"ACT English Math Reading Science timed exams"},
  ]},
  { label:"LEARNING", items:[
    {id:"practice",label:"SAT Practice",icon:BookOpen,keywords:"SAT questions drills"},
    {id:"agent",label:"AI Study Agent",icon:BrainCircuit,keywords:"personalized tutoring"},
  ]},
  // Optional tools stay accessible, without cluttering the primary sidebar
  // or deleting their stored lessons, tests, saved questions or task history.
  { label:"MORE TOOLS", items:[
    {id:"daily",label:"Today's Plan",icon:Target,keywords:"recommendations"},
    {id:"mistakes",label:"Mistake Notebook",icon:BookMarked,keywords:"incorrect missed"},
    {id:"insights",label:"Analytics",icon:ChartColumn,keywords:"progress"},
    {id:"calendar",label:"Study Calendar",icon:CalendarDays,keywords:"schedule deadlines"},
    {id:"history",label:"Test History",icon:History,keywords:"scores"},
    {id:"plan",label:"Study Planner",icon:ClipboardList,keywords:"goals"},
    {id:"concepts",label:"Concept Library",icon:LibraryBig,keywords:"grammar mathematics lessons"},
    {id:"vocabulary",label:"Vocabulary Lab",icon:Languages,keywords:"flashcards words"},
    {id:"bookmarks",label:"Saved Questions",icon:Bookmark,keywords:"review"},
    {id:"tutor",label:"SAT Tutor",icon:MessageCircle,keywords:"explanations"},
    {id:"calculator",label:"Math Graphing Lab",icon:Calculator,keywords:"graphs"},
    {id:"methodology",label:"Methodology",icon:Lightbulb,keywords:"scoring"},
  ]},
];
export const NAVIGATION_ITEMS = NAVIGATION_GROUPS.flatMap(group=>group.items);
export const PAGE_LABELS: Record<Page,string> = {
  "choose-exam":"Choose your exam",
  dashboard:"Overview","admin-users":"Manage accounts",practice:"Practice Lab",history:"Test History",
  plan:"Study Plan",settings:"Settings","add-test":"Log a test",
  classrooms:"Classrooms",mistakes:"Mistake Notebook",insights:"Analytics",
  daily:"Today's Plan",tutor:"SAT Tutor",agent:"AI Study Agent",calculator:"Math Graphing Lab",
  calendar:"Study Calendar",bookmarks:"Saved Questions",
  vocabulary:"Vocabulary Lab",concepts:"Concept Library",
  exams:"SAT Exams","est-i":"EST I Exams",act:"ACT Exams",
  methodology:"Methodology",
};
/** One global account, but a separate navigation flow for each selected exam. */
export function navigationForRole(
  role:AccountRole|null,workspace:ExamWorkspace|null="sat",
): readonly NavigationGroup[] {
  if(role==="admin")return [
    {label:"ADMINISTRATION",items:[
      {id:"dashboard",label:"Platform overview",icon:ShieldCheck,keywords:"admin services health"},
      {id:"admin-users",label:"Manage accounts",icon:School,keywords:"users students instructors approval permissions"},
    ]},
    {label:"ACCOUNT",items:[{id:"settings",label:"My settings",icon:Settings,keywords:"profile"}]},
  ];
  if(role==="instructor")return [
    {label:"TEACHING",items:[
      {id:"dashboard",label:"Instructor home",icon:LayoutDashboard,keywords:"teacher overview"},
      {id:"classrooms",label:"My classrooms",icon:School,keywords:"assignments quizzes question bank students"},
    ]},
    {label:"ACCOUNT",items:[{id:"settings",label:"Settings",icon:Settings,keywords:"profile"}]},
  ];
  const find=(id:Page)=>NAVIGATION_ITEMS.find(item=>item.id===id)!;
  const shared={label:"ACCOUNT",items:[find("classrooms"),find("settings")]};
  if(workspace===null)return [
    {label:"YOUR EXAM",items:[find("choose-exam")]},
    shared,
  ];
  if(workspace==="est-i"||workspace==="act")return [
    {label:workspace==="est-i"?"EST I WORKSPACE":"ACT WORKSPACE",items:[
      find("choose-exam"),{...find(workspace),label:"Learning workspace",keywords:"dashboard practice timed exam review analytics study plan"},
    ]},
    shared,
  ];
  return NAVIGATION_GROUPS.map(group=>({
    ...group,
    items:group.items.filter(item=>item.id!=="est-i"&&item.id!=="act")
      .map(item=>item.id==="dashboard"&&role==="instructor"
        ?{...item,label:"Instructor overview",keywords:"teacher classes lessons"}
        :item),
  }));
}
export function searchNavigation(
  query:string,role:AccountRole|null=null,workspace:ExamWorkspace|null="sat",
): NavigationItem[] {
  const entries=navigationForRole(role,workspace).flatMap(group=>group.items);
  const q=query.trim().toLocaleLowerCase();
  if(!q)return [...entries];
  return entries.filter(item=>
    [item.label,item.id,item.keywords??""].some(text=>text.toLocaleLowerCase().includes(q)));
}
