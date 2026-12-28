"use client";

import Link from "next/link";
import { ArrowRight, Menu } from "lucide-react";
import { useEffect, useRef } from "react";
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
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    // Tapping a non-focusable surface may leave blur.relatedTarget null.
    function dismiss(event: PointerEvent) {
      const details = menu.current;
      if (details?.open && !event.composedPath().includes(details)) details.open = false;
    }
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, []);

  const navigation = PUBLIC_NAVIGATION.map(({ href, label }) => (
    <Link
      key={href}
      href={href}
      prefetch={false}
      aria-current={activePath === href ? "page" : undefined}
      onClick={() => {
        if (menu.current) menu.current.open = false;
      }}
    >
      {label}
    </Link>
  ));

  return (
    <header className="public-header">
      <div className="public-header__inner">
        <Link href="/" className="public-home-link">
          <HybridBrand />
        </Link>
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
          ref={menu}
          className="public-mobile-navigation"
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
              event.currentTarget.open = false;
          }}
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
