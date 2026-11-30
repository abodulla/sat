import type { Metadata } from "next";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata: Metadata = {
  title: "Student SAT Preparation | SAT Studio",
  description: "Explore practice, mistakes, lessons, planning, vocabulary and private progress in SAT Studio.",
};

export default function Page() {
  return <PublicInformationPage pageKey="students" />;
}
