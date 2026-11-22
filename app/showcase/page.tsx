import type { Metadata } from "next";
import { MeetingShowcase } from "@/features/showcase/MeetingShowcase";

export const metadata: Metadata = {
  title: "Interactive Product Walkthrough | SAT Studio",
  description:
    "A clearly labeled design preview of the SAT Studio learning platform. No user data or live account access.",
  robots: { index: false, follow: false },
};

export default function ShowcasePage() {
  return <MeetingShowcase />;
}
