import { publicPageMetadata } from "@/features/marketing/seo";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata = publicPageMetadata(
  "/digital-sat",
  "Digital SAT Exam & Practice | SAT Studio",
  "Understand the Digital SAT format, exam modules and SAT Studio's independent practice workflow.",
);

export default function Page() {
  return <PublicInformationPage pageKey="digital-sat" />;
}
