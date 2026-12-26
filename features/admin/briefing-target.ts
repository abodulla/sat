import type { BriefingItem } from "@/lib/domain/admin-briefing";

// Short-lived navigation intent only. The destination independently loads
// its authorized data before a matching record can receive focus.
let target:
  { account: string; item: BriefingItem; expires: number } | undefined;
export function setBriefingTarget(account: string, item: BriefingItem) {
  target = { account, item, expires: Date.now() + 15000 };
}
function pending() {
  if (target && target.expires > Date.now()) return target;
}
export function takeReviewScope(account: string) {
  const dest = pending();
  return dest?.account === account ? dest.item.scope : undefined;
}
export function briefingOffset() {
  return pending()?.item.offset ?? 0;
}
export function openCases(account: string) {
  const dest = pending();
  return dest?.account === account && dest.item.category === "Case";
}
export function focusBriefingTarget(node: HTMLElement | null, id: string) {
  if (!node || pending()?.item.id !== id) return;
  requestAnimationFrame(() => {
    if (!node.isConnected || pending()?.item.id !== id) return;
    target = undefined;
    for (let p = node.parentElement; p; p = p.parentElement)
      if (p instanceof HTMLDetailsElement) p.open = true;
    node.tabIndex = -1;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "center" });
  });
}
