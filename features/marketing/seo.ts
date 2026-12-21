import type { Metadata } from "next";

export function publicSeoOrigin(env = process.env): URL | undefined {
  if (
    env.NODE_ENV !== "production" ||
    env.SAT_STAGING === "1" ||
    (env.VERCEL_ENV && env.VERCEL_ENV !== "production")
  ) {
    return undefined;
  }

  try {
    const url = new URL(env.SAT_PUBLIC_BASE_URL ?? "");
    if (
      url.protocol === "https:" &&
      url.pathname === "/" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    ) {
      return new URL(url.origin);
    }
  } catch {
    return undefined;
  }
}

export function publicPageMetadata(
  path: string,
  title: string,
  description: string,
): Metadata {
  const origin = publicSeoOrigin();
  const canonical = origin && new URL(path, origin);
  return {
    title,
    description,
    ...(canonical && { alternates: { canonical } }),
    openGraph: {
      type: "website",
      siteName: "SAT Studio",
      title,
      description,
      ...(canonical && { url: canonical }),
    },
  };
}
