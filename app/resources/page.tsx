import type { Metadata } from "next";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata: Metadata = {
  title: "Digital SAT Study Resources | SAT Studio",
  description: "A structured SAT skill guide with official test resources and study methods.",
};

export default function Page() {
  return <PublicInformationPage pageKey="resources" />;
}
