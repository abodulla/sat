/** The SVG inherits the enclosing surface's color scheme, including in mixed-theme tabs. */
export function HybridBrand() {
  return (
    <img
      className="hybrid-brand"
      src="/sat-studio.svg"
      alt="SAT Studio"
      width={283}
      height={105}
    />
  );
}

/** Compact surfaces already have a text label or their own accessible name. */
export function BrandMark({ size }: { size: number }) {
  return <img src="/favicon.svg" alt="" width={size} height={size} />;
}
