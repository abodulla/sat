import type { Metadata } from "next";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata: Metadata = {
  title: "SAT Studio for Teachers | SAT Studio",
  description: "Classroom management, assessments, grading, feedback and instructor-only workflows.",
};

export default function Page() {
  return <PublicInformationPage pageKey="teachers" />;
}
