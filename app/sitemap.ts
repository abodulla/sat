import type { MetadataRoute } from "next";
import { LAUNCH_PAGE_KEYS } from "@/features/marketing/launchContent";
import { PUBLIC_NAVIGATION } from "@/features/marketing/navigation";
import { publicSeoOrigin } from "@/features/marketing/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = publicSeoOrigin();
  if (!origin) return [];

  const publicPaths = [
    "/",
    ...PUBLIC_NAVIGATION.map(({ href }) => href),
    ...LAUNCH_PAGE_KEYS.map((key) => `/${key}`),
  ];
  return publicPaths.map((path) => ({ url: new URL(path, origin).href }));
}
