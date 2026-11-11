import {
  BookMarked, BookOpen, Calculator, CalendarDays, Bookmark, Languages,
  LibraryBig, FileCheck2, Lightbulb, ChartColumn, ClipboardList, History,
  LayoutDashboard, MessageCircle, BrainCircuit, School, Settings, ShieldCheck, Target,
  type LucideIcon,
} from "lucide-react";
import type { Page } from "./model";
import type { AccountRole } from "@/lib/roles";

export type NavigationItem = {id:Page; label:string; icon:LucideIcon; keywords?:string};
export type NavigationGroup = {label:string; items:readonly NavigationItem[]};

export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  { label:"WORKSPACE", items:[
    {id:"dashboard",label:"Overview",icon:LayoutDashboard,keywords:"home score"},
    {id:"classrooms",label:"Classrooms",icon:School,keywords:"teacher assignments"},
    {id:"daily",label:"Today's plan",icon:Target,keywords:"recommendations"},
    {id:"calendar",label:"Study Calendar",icon:CalendarDays,keywords:"schedule deadlines"},
  ]},
  { label:"LEARN & PRACTICE", items:[
    {id:"practice",label:"Practice Lab",icon:BookOpen,keywords:"questions drills"},
    {id:"exams",label:"Mock Exams",icon:FileCheck2,keywords:"full sat test"},
    {id:"extra-exams",label:"EST I & ACT Practice",icon:BookOpen,keywords:"EST English Math ACT Reading Science exam practice"},
    {id:"concepts",label:"Concept Library",icon:LibraryBig,keywords:"grammar mathematics lessons"},
    {id:"vocabulary",label:"Vocabulary Lab",icon:Languages,keywords:"flashcards words"},
    {id:"bookmarks",label:"Saved Questions",icon:Bookmark,keywords:"review"},
    {id:"mistakes",label:"Mistake Notebook",icon:BookMarked,keywords:"incorrect missed"},
    {id:"agent",label:"AI Study Agent",icon:BrainCircuit,keywords:"AI agent personalized study plan tools"},
    {id:"tutor",label:"SAT Tutor",icon:MessageCircle,keywords:"ai guidance"},
    {id:"calculator",label:"Math Graphing Lab",icon:Calculator,keywords:"graphs"},
  ]},
  { label:"INSIGHTS & TOOLS", items:[
    {id:"insights",label:"Analytics",icon:ChartColumn,keywords:"progress"},
    {id:"history",label:"Test History",icon:History,keywords:"scores"},
    {id:"plan",label:"Study Planner",icon:ClipboardList,keywords:"goals"},
    {id:"methodology",label:"Methodology",icon:Lightbulb,keywords:"scoring"},
    {id:"settings",label:"Settings",icon:Settings,keywords:"profile account"},
  ]},
];
export const NAVIGATION_ITEMS = NAVIGATION_GROUPS.flatMap(group=>group.items);
export const PAGE_LABELS: Record<Page,string> = {
  dashboard:"Overview",practice:"Practice Lab",history:"Test History",
  plan:"Study Plan",settings:"Settings","add-test":"Log a test",
  classrooms:"Classrooms",mistakes:"Mistake Notebook",insights:"Analytics",
  daily:"Today's Plan",tutor:"SAT Tutor",agent:"AI Study Agent",calculator:"Math Graphing Lab",
  calendar:"Study Calendar",bookmarks:"Saved Questions",
  vocabulary:"Vocabulary Lab",concepts:"Concept Library",
  exams:"Mock Exams","extra-exams":"EST I & ACT Practice",methodology:"Methodology",
};
/** Only expose pages belonging to this workspace; API permission checks still apply. */
export function navigationForRole(role:AccountRole|null): readonly NavigationGroup[] {
  if(role==="admin")return [{
    label:"ADMINISTRATION",items:[
      {id:"dashboard",label:"Platform overview",icon:ShieldCheck,keywords:"admin status health"},
      {id:"settings",label:"My settings",icon:Settings,keywords:"account"},
    ],
  }];
  if(role==="instructor")return NAVIGATION_GROUPS.map(group=>({
    ...group,items:group.items.map(item=>item.id==="dashboard"
      ?{...item,label:"Instructor overview",keywords:"teacher classes lessons"}
      :item),
  }));
  return NAVIGATION_GROUPS;
}
export function searchNavigation(query:string,role:AccountRole|null=null): NavigationItem[] {
  const entries=navigationForRole(role).flatMap(group=>group.items);
  const q=query.trim().toLocaleLowerCase();
  if(!q) return [...entries];
  return entries.filter(item =>
    [item.label, item.id, item.keywords??""].some(text=>text.toLocaleLowerCase().includes(q)));
}
