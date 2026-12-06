import type { Metadata } from "next";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import { HelpCenter } from "@/features/help/HelpCenter";

export const metadata: Metadata = {
  title: "Help & guides | SAT Studio",
  description:
    "Find help with SAT Studio accounts, practice exams, classrooms, permissions and prepaid passes.",
};

export default function HelpPage() {
  return (
    <div className="public-landing public-information-page">
      <a className="public-skip" href="#public-main">
        Skip to main content
      </a>
      <PublicWebsiteHeader activePath="/help" />
      <main id="public-main" className="public-main" tabIndex={-1}>
        <HelpCenter />
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}
