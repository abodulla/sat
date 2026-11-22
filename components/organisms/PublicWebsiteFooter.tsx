import { Brand } from "@/components/atoms/Brand";
import { PUBLIC_NAVIGATION } from "@/features/marketing/publicContent";

export function PublicWebsiteFooter() {
  return (
    <footer className="public-footer">
      <a href="/" className="public-home-link" aria-label="SAT Studio homepage"><Brand /></a>
      <nav className="public-footer__navigation" aria-label="Footer navigation">
        {PUBLIC_NAVIGATION.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
      </nav>
      <p>
        Independent SAT preparation software. Not affiliated with or endorsed by College Board.
      </p>
      <span>© {new Date().getFullYear()} SAT Studio</span>
    </footer>
  );
}
