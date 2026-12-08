"use client";

import { ArrowRight, Menu } from "lucide-react";
import { useRef } from "react";
import { PublicThemeToggle } from "./PublicThemeToggle";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { PUBLIC_NAVIGATION } from "@/features/marketing/navigation";

type PublicWebsiteHeaderProps = {
  activePath?: string;
  onSignIn?: () => void;
  onRegister?: () => void;
};

/** Shared top-level navigation for every public route, including mobile. */
export function PublicWebsiteHeader({
  activePath = "/",
  onSignIn,
  onRegister,
}: PublicWebsiteHeaderProps) {
  const summary = useRef<HTMLElement>(null);
  const navigation = PUBLIC_NAVIGATION.map(({ href, label }) => (
    <a key={href} href={href} aria-current={activePath === href ? "page" : undefined}>
      {label}
    </a>
  ));

  return (
    <header className="public-header">
      <div className="public-header__inner">
        <a href="/" className="public-home-link">
          <HybridBrand />
        </a>
        <nav className="public-desktop-nav" aria-label="Public website">
          {navigation}
        </nav>
        <div className="public-header__actions">
          <PublicThemeToggle />
          {onSignIn ? (
            <button type="button" className="public-button public-button--quiet" onClick={onSignIn}>
              Sign in
            </button>
          ) : (
            <a className="public-button public-button--quiet" href="/?entry=login">
              Sign in
            </a>
          )}
          {onRegister ? (
            <button type="button" className="public-button public-button--primary" onClick={onRegister}>
              Create account <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : (
            <a className="public-button public-button--primary" href="/?entry=register">
              Create account <ArrowRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
        <details
          className="public-mobile-navigation"
          onKeyDown={(event) => {
            if (event.key === "Escape" && event.currentTarget.open) {
              event.currentTarget.open = false;
              summary.current?.focus();
            }
          }}
        >
          <summary ref={summary}><Menu size={20} aria-hidden="true" /><span>Menu</span></summary>
          <nav aria-label="Mobile website">
            {navigation}
            {onRegister ? (
              <button type="button" className="public-button public-button--primary" onClick={onRegister}>
                Create account <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : (
              <a className="public-button public-button--primary" href="/?entry=register">
                Create account <ArrowRight size={15} aria-hidden="true" />
              </a>
            )}
          </nav>
        </details>
      </div>
    </header>
  );
}
