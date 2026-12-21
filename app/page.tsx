import Studio from "@/components/Studio";
import { publicPageMetadata } from "@/features/marketing/seo";

export const metadata = publicPageMetadata(
  "/",
  "SAT Studio | Digital SAT Practice and Study Planning",
  "Prepare for the Digital SAT with Reading & Writing and Math practice, focused exam sessions, mistake review, and evidence-based study planning.",
);

export default function Home() {
  return <Studio />;
}
