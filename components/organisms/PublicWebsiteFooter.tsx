import { PublicAmbientMotion } from "./PublicAmbientMotion";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { LAUNCH_PAGE_KEYS, LAUNCH_PAGES } from "@/features/marketing/launchContent";
import { PUBLIC_NAVIGATION } from "@/features/marketing/navigation";

export function PublicWebsiteFooter() {
  return (
    <footer className="public-footer">
      <a href="/" className="public-home-link"><HybridBrand /></a>
      <nav className="public-footer__navigation" aria-label="Footer navigation">
        {PUBLIC_NAVIGATION.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
        {LAUNCH_PAGE_KEYS.map((key) => (
          <a key={key} href={`/${key}`}>{LAUNCH_PAGES[key].label}</a>
        ))}
      </nav>
      <p>
        Independent SAT preparation software. Not affiliated with or endorsed by College Board.
      </p>
      <span>© {new Date().getFullYear()} SAT Studio</span>
      <PublicAmbientMotion />
    </footer>
  );
}
