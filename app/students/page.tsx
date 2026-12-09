import { publicPageMetadata } from "@/features/marketing/seo";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata = publicPageMetadata(
  "/students",
  "Student SAT Preparation | SAT Studio",
  "Explore practice, mistakes, lessons, planning, vocabulary and private progress in SAT Studio.",
);

export default function Page() {
  return <PublicInformationPage pageKey="students" />;
}
