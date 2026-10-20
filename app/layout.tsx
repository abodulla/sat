import type { Metadata } from "next";
import "./globals.css";
import "./academy.css";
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
      <body>{children}</body>
    </html>
  );
}
