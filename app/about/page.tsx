import { publicPageMetadata } from "@/features/marketing/seo";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata = publicPageMetadata(
  "/about",
  "About SAT Studio | SAT Studio",
  "Learn how SAT Studio supports independent SAT preparation and permission-based classrooms.",
);

export default function Page() {
  return <PublicInformationPage pageKey="about" />;
}
