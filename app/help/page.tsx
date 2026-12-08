import { publicPageMetadata } from "@/features/marketing/seo";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import { HelpCenter } from "@/features/help/HelpCenter";
import { configuredMailbox } from "@/lib/server/auth/configured-mailbox";

export const dynamic = "force-dynamic";

export const metadata = publicPageMetadata(
  "/help",
  "Help & guides | SAT Studio",
  "Find help with SAT Studio accounts, practice exams, classrooms, permissions and prepaid passes.",
);

export default function HelpPage() {
  return (
    <div className="public-landing public-information-page">
      <a className="public-skip" href="#public-main">
        Skip to main content
      </a>
      <PublicWebsiteHeader activePath="/help" />
      <main id="public-main" className="public-main" tabIndex={-1}>
        <HelpCenter supportEmail={configuredMailbox(process.env.SAT_SUPPORT_EMAIL)} />
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}
