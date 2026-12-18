"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useLanguage,MenuLanguage} from "@/features/studio/Language";
import Link from "next/link";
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
  const { t: ui } = useInterfaceLanguage();
  const {language,t}=useLanguage();
  const summary = useRef<HTMLElement>(null);
  const navigation = PUBLIC_NAVIGATION.map(({ href, label }) => (
    <Link key={href} href={href} aria-current={activePath === href ? "page" : undefined} onClick={()=>{const details=summary.current?.parentElement;if(details instanceof HTMLDetailsElement) details.open=false;}}>
      {t(label)}
    </Link>
  ));

  return (
    <header className="public-header">
      <div className="public-header__inner">
        <Link href="/" className="public-home-link">
          <HybridBrand />
        </Link>
        <nav {...language} className="public-desktop-nav" aria-label={ui("Public website")}>
          {navigation}
          <MenuLanguage/>
        </nav>
        <div className="public-header__actions">
          <PublicThemeToggle />
          {onSignIn ? (
            <button type="button" className="public-button public-button--quiet" onClick={onSignIn}>
              {t("Sign in")}
            </button>
          ) : (
            <a className="public-button public-button--quiet" href="/?entry=login">
              {t("Sign in")}
            </a>
          )}
          {onRegister ? (
            <button type="button" className="public-button public-button--primary" onClick={onRegister}>
              {t("Create account")} <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : (
            <a className="public-button public-button--primary" href="/?entry=register">
              {t("Create account")} <ArrowRight size={15} aria-hidden="true" />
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
          <summary ref={summary}><Menu size={20} aria-hidden="true" /><span>{t("Menu")}</span></summary>
          <nav {...language} aria-label={ui("Mobile website")}>
            {navigation}
          <MenuLanguage/>
            {onRegister ? (
              <button type="button" className="public-button public-button--primary" onClick={onRegister}>
                {t("Create account")} <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : (
              <a className="public-button public-button--primary" href="/?entry=register">
                {t("Create account")} <ArrowRight size={15} aria-hidden="true" />
              </a>
            )}
          </nav>
        </details>
      </div>
    </header>
  );
}
