import type { Metadata } from "next";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata: Metadata = {
  title: "Parents and Learning Centers | SAT Studio",
  description: "Explore proposed consent-aware parent and center portals, with honest availability details.",
};

export default function Page() {
  return <PublicInformationPage pageKey="families" />;
}
