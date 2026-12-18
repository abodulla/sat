import { notFound } from "next/navigation";
import { LaunchContent } from "@/components/templates/LaunchContent";
import {
  isLaunchPage,
  LAUNCH_PAGE_KEYS,
  LAUNCH_PAGES,
} from "@/features/marketing/launchContent";
import { publicPageMetadata } from "@/features/marketing/seo";

type Props = { params: Promise<{ launchPage: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return LAUNCH_PAGE_KEYS.map((launchPage) => ({ launchPage }));
}

export async function generateMetadata({ params }: Props) {
  const { launchPage } = await params;
  if (!isLaunchPage(launchPage)) notFound();
  const page = LAUNCH_PAGES[launchPage];
  return publicPageMetadata(`/${launchPage}`, `${page.title} | SAT Studio`, page.description);
}

export default async function Page({ params }: Props) {
  const { launchPage } = await params;
  if (!isLaunchPage(launchPage)) notFound();
  return <LaunchContent launchPage={launchPage} />;
}
