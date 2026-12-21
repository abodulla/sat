import { publicPageMetadata } from "@/features/marketing/seo";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata = publicPageMetadata(
  "/families",
  "Parents and Learning Centers | SAT Studio",
  "Explore privacy-first parent and center workflows with consented progress and classroom summaries.",
);

export default function Page() {
  return <PublicInformationPage pageKey="families" />;
}
