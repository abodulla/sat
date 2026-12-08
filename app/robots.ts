import type { MetadataRoute } from "next";
import { publicSeoOrigin } from "@/features/marketing/seo";

export default function robots(): MetadataRoute.Robots {
  const origin = publicSeoOrigin();
  if (!origin) return { rules: { userAgent: "*", disallow: "/" } };

  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: new URL("/sitemap.xml", origin).href,
  };
}
