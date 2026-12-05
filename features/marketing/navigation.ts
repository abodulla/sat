/**
 * Navigation stays small and client-safe. Long-form editorial copy belongs
 * in publicContent.ts, so the public header does not ship every article.
 */
export const PUBLIC_NAVIGATION = [
  { href: "/digital-sat", label: "Digital SAT" },
  { href: "/students", label: "Students" },
  { href: "/teachers", label: "Teachers" },
  { href: "/families", label: "Parents & centers" },
  { href: "/resources", label: "Resources" },
  { href: "/about", label: "About" },
  { href: "/help", label: "Help" },
] as const;
