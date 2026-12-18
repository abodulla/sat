"use client";
import { useSyncExternalStore } from "react";
import { arabicLabel } from "@/lib/domain/arabic-navigation";
const key = "sat:menus:language";
let fallback = false;
function read() {
  try {
    return (localStorage.getItem(key) ?? (fallback ? "ar" : "en")) === "ar";
  } catch {
    return fallback;
  }
}
function subscribe(fn: () => void) {
  window.addEventListener(key, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(key, fn);
    window.removeEventListener("storage", fn);
  };
}
const englishLabel = (s:string) => s;
export function useLanguage() {
  const ar = useSyncExternalStore(subscribe, read, () => false);
  return {
    ar,
    language: { lang: ar ? "ar" : "en", dir: ar ? "rtl" : "ltr" },
    t: ar ? arabicLabel : englishLabel,
  };
}
export function MenuLanguage() {
  const { ar } = useLanguage();
  return (
    <button
      type="button"
      className="menu-language"
      lang={ar ? "en" : "ar"}
      aria-label={ar ? "EN — English menus" : "عربي — لغة القوائم"}
      onClick={() => {
        fallback = !ar;
        try {
          localStorage.setItem(key, ar ? "en" : "ar");
        } catch {
          /* In-memory choice for private browsing. */
        }
        window.dispatchEvent(new Event(key));
      }}
    >
      {ar ? "EN" : "عربي"}
    </button>
  );
}
