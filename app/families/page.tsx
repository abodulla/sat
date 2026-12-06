import type { Metadata } from "next";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata: Metadata = {
  title: "Parents and Learning Centers | SAT Studio",
  description: "Explore privacy-first parent and center workflows with consented progress and classroom summaries.",
};

export default function Page() {
  return <PublicInformationPage pageKey="families" />;
}
