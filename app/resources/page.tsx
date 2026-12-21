import { publicPageMetadata } from "@/features/marketing/seo";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata = publicPageMetadata(
  "/resources",
  "Digital SAT Study Resources | SAT Studio",
  "A structured SAT skill guide with official test resources and study methods.",
);

export default function Page() {
  return <PublicInformationPage pageKey="resources" />;
}
