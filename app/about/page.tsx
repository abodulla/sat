import type { Metadata } from "next";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata: Metadata = {
  title: "About SAT Studio | SAT Studio",
  description: "Our mission, product principles, accessible engineering standards and development transparency.",
};

export default function Page() {
  return <PublicInformationPage pageKey="about" />;
}
