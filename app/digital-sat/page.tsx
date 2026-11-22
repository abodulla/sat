import type { Metadata } from "next";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata: Metadata = {
  title: "Digital SAT Exam & Practice | SAT Studio",
  description: "Understand the Digital SAT format, exam modules and SAT Studio's independent practice workflow.",
};

export default function Page() {
  return <PublicInformationPage pageKey="digital-sat" />;
}
