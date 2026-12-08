import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import "./academy.css";
import "@/features/study/study.css";
import "@/features/study/concepts.css";
import "@/features/exams/exams.css";
import "@/features/classrooms/classrooms.css";
import "@/features/academy/tutor.css";
import "@/features/academy/study-agent.css";
import "@/features/studio/mission-control.css";
import "@/features/studio/cloud-recovery.css";
export const metadata: Metadata = {
  title: "SAT Studio | Intelligent SAT Preparation",
  description:
    "Your SAT command center: practice questions, progress analytics, mistakes, and a personalized study plan.",
  applicationName: "SAT Studio",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
