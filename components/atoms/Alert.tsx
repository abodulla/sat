import type { ReactNode } from "react";

/** Shared error message: preserve the existing notice styling and accessibility. */
export function Alert({ children }: { children: ReactNode }) {
  return (
    <p className="notice" role="alert">
      {children}
    </p>
  );
}
