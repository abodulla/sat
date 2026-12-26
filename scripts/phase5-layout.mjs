import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";

// Keep a populated zoom regression in CI alongside the dedicated workers. Use the
// populated panel in the ongoing journey, then restore the original display.
export async function checkLayout(page, name, control) {
  const phase6 = process.argv[2] === "--phase-6" || name === "learning-report";
  if (!phase6 && process.argv[2] !== "--phase-5") return;
  const layout = page.locator(".role-layout");
  const initial = await layout.getAttribute("data-workspace-theme");
  const mode = await layout.getAttribute("data-workspace-variant");
  const viewport = page.viewportSize();
  const dir = process.env.SAT_TEST_ARTIFACT_DIR;
  if (dir) await mkdir(dir, { recursive: true });
  for (const theme of [initial === "light" ? "dark" : "light", initial]) {
    await page.setViewportSize({ width: 1366, height: 880 });
    await page
      .getByRole("button", {
        name: "Switch to " + theme + " mode",
        exact: true,
      })
      .press("Enter");
    await page
      .locator('.role-layout[data-workspace-theme="' + theme + '"]')
      .waitFor();
    for (const [width, zoom = false] of [
      ...(phase6 ? [[1920]] : []),
      [1366],
      [768],
      [390],
      [375],
      [320],
      [1366, true],
    ]) {
      await page.setViewportSize({ width, height: 880 });
      await page.evaluate((z) => {
        document.body.style.zoom = z ? "200%" : "";
      }, zoom);
      await control.focus();
      const label = [mode, name, theme, width, zoom ? "200" : "100"].join("-");
      const state = await control.evaluate(async (el) => {
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const heading = document.querySelector(".dynamic-topbar__title h1");
        return {
          readableTitle: !heading || heading.offsetHeight <= 2 * parseFloat(getComputedStyle(heading).lineHeight) + 1,
          focused: document.activeElement === el,
          reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
          fits: document.documentElement.scrollWidth <= innerWidth + 2,
          visible:
            el.getBoundingClientRect().width > 0 &&
            el.getBoundingClientRect().right <= innerWidth + 2,
        };
      });
      if (
        dir &&
        (width === 320 || zoom || !Object.values(state).every(Boolean))
      ) {
        await control.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: join(dir, (phase6 ? "phase6-" : "phase5-") + label + ".png"),
          animations: "disabled",
        });
      }
      assert.deepEqual(
        state,
        { readableTitle: true, focused: true, reduced: true, fits: true, visible: true },
        label + " keyboard, motion and fit",
      );
    }
    await page.evaluate(() => {
      document.body.style.zoom = "";
    });
  }
  await page.setViewportSize(viewport);
  console.log("PASS Chromium", mode, name, "light/dark responsive and zoom");
}
