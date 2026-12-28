import type { Metadata } from "next";
import Script from "next/script";
import { publicSeoOrigin } from "@/features/marketing/seo";
import "./design-tokens.css";
import "./globals.css";
import "./academy.css";
import "@/features/study/study.css";
import "@/features/study/concepts.css";
import "@/features/exams/exams.css";
import "@/features/classrooms/classrooms.css";
import "@/features/classrooms/hybrid-classroom-workspaces.css";
import "@/features/academy/tutor.css";
import "@/features/academy/study-agent.css";
import "@/features/studio/mission-control.css";
import "@/features/studio/cloud-recovery.css";
import "@/features/dashboard/dashboard.css";
import "@/features/dashboard/hybrid-v2.css";
import "@/features/dashboard/hybrid-layout.css";
import "@/features/dashboard/hybrid-student.css";
import "@/features/dashboard/hybrid-content.css";
import "@/features/exams/hybrid-exam.css";
import "@/features/studio/public-landing.css";
import "@/features/marketing/public-pages.css";
import "@/features/marketing/public-website.css";
import "@/features/studio/hybrid-auth.css";
import "@/features/workflows/hybrid-screens.css";
import "@/features/workflows/hybrid-deep-states.css";
import "@/features/workflows/role-operation-screens.css";
import "@/features/workflows/family-center.css";
import "@/features/exams/exam-session-v3.css";
import "@/features/dashboard/student-layout-v3.css";
import "@/features/exams/exam-catalog-v3.css";
import "@/features/dashboard/instructor-professional.css";
import "@/features/studio/workspace-refinement.css";
import "@/features/studio/student-workspace.css";
import "@/features/help/help.css";
import "@/features/studio/studio-design.css";
import "@/features/classrooms/teaching-workspace.css";
import "@/features/dashboard/student-approved-design.css";
import "@/features/exams/student-exam-experience.css";
import "@/features/studio/views/practice-set-builder.css";
import "@/features/studio/views/question-bank-library.css";
import "@/features/study/student-library-design.css";
import "@/features/study/student-vocabulary-design.css";
import "@/features/academy/student-study-guide.css";
import "@/features/studio/views/mistake-mastery-design.css";
import "@/features/studio/views/student-analytics.css";
import "@/features/studio/student-ui.css";
import "./forced-colors.css";

export const metadata: Metadata = {
  applicationName: "SAT Studio",
  icons: { icon: { url: "/favicon.svg", type: "image/svg+xml" } },
  robots: publicSeoOrigin()
    ? { index: true, follow: true }
    : { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr" translate="no">
      <body>
        {children}
        {process.env.VERCEL === "1" && process.env.SAT_PUBLIC_ANALYTICS === "1" && (
          <Script src="/sat-public-analytics.js" strategy="afterInteractive" />
        )}
      </body>
    </html>
  );
}
