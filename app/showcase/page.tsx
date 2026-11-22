import { redirect } from "next/navigation";

/**
 * The meeting route opens the exact approved standalone Hybrid prototype.
 * Its scenarios are browser-local and never call production services.
 */
export default function ShowcasePage() {
  redirect("/sat-studio-hybrid-demo.html");
}
