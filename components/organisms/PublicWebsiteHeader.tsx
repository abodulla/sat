"use client";

import { ArrowRight, Menu } from "lucide-react";
import { Brand } from "@/components/atoms/Brand";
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
  const navigation = PUBLIC_NAVIGATION.map(({ href, label }) => (
    <a key={href} href={href} aria-current={activePath === href ? "page" : undefined}>
      {label}
    </a>
  ));

  return (
    <header className="public-header">
      <div className="public-header__inner">
        <a href="/" className="public-home-link" aria-label="SAT Studio homepage">
          <Brand />
        </a>
        <nav className="public-desktop-nav" aria-label="Public website">
          {navigation}
        </nav>
        <details className="public-mobile-navigation">
          <summary><Menu size={18} aria-hidden="true" /> Explore</summary>
          <nav aria-label="Mobile website">{navigation}<a className="public-mobile-preview-link" href="/showcase">Interactive demo</a></nav>
        </details>
        <div className="public-header__actions">
          <a className="public-button public-button--preview" href="/showcase" title="Explore the approved interactive SAT Studio prototype">
            Interactive demo
          </a>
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
              Get started <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : (
            <a className="public-button public-button--primary" href="/?entry=register">
              Get started <ArrowRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
