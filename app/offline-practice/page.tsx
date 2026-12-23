import { OfflinePractice } from "@/features/studio/OfflinePractice";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-static";

export default function DownloadedPractice() {
  return (
    <main data-offline-shell="">
      <OfflinePractice />
    </main>
  );
}
