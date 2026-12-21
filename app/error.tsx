"use client";

import { HybridBrand } from "@/components/atoms/HybridBrand";
import { StudioError } from "@/components/atoms/StudioStatus";

export default function AppError({ reset }: { reset: () => void }) {
  return (
    <main className="studio-entry">
      <div className="studio-entry__card">
        <HybridBrand />
        <h1>This page couldn’t load</h1>
        <StudioError
          title="Something interrupted this page"
          message="Try loading it again. If the problem continues, visit Help & guides."
          onRetry={reset}
        />
        <a href="/help" className="studio-entry__link">Help &amp; guides</a>
      </div>
    </main>
  );
}
