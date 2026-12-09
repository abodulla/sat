import { publicPageMetadata } from "@/features/marketing/seo";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata = publicPageMetadata(
  "/teachers",
  "SAT Studio for Teachers | SAT Studio",
  "Classroom management, assessments, grading, feedback and instructor-only workflows.",
);

export default function Page() {
  return <PublicInformationPage pageKey="teachers" />;
}
