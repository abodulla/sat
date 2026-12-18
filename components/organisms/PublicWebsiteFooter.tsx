"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import Link from "next/link";
import { PublicAmbientMotion } from "./PublicAmbientMotion";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { LAUNCH_PAGE_KEYS, LAUNCH_PAGES } from "@/features/marketing/launchContent";
import { PUBLIC_NAVIGATION } from "@/features/marketing/navigation";

export function PublicWebsiteFooter() {
  const { t: ui, language } = useInterfaceLanguage();
  return (
    <footer {...language} className="public-footer" data-platinum-surface="card">
      <Link href="/" className="public-home-link"><HybridBrand /></Link>
      <nav className="public-footer__navigation" aria-label={ui("Footer navigation")}>
        {PUBLIC_NAVIGATION.map(({ href, label }) => <Link key={href} href={href}>{ui(label)}</Link>)}
        {LAUNCH_PAGE_KEYS.map((key) => (
          <Link key={key} href={`/${key}`}>{ui(LAUNCH_PAGES[key].label)}</Link>
        ))}
      </nav>
      <p>
        {ui("Independent SAT preparation software. Not affiliated with or endorsed by College Board.")}
      </p>
      <span>© {new Date().getFullYear()} SAT Studio</span>
      <PublicAmbientMotion />
    </footer>
  );
}
