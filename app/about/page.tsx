import type { Metadata } from "next";
import { PublicInformationPage } from "@/components/templates/PublicInformationPage";

export const metadata: Metadata = {
  title: "About SAT Studio | SAT Studio",
  description: "Learn how SAT Studio supports independent SAT preparation and permission-based classrooms.",
};

export default function Page() {
  return <PublicInformationPage pageKey="about" />;
}
