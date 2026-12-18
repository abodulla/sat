import { chromium } from "playwright";
import { publicPaths } from "./test-platform-pages-browser.mjs";
import assert from "node:assert/strict";
export async function rtl(base, jars) {
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    const page = await browser.newPage({
      baseURL: base,
      viewport: { width: 1440, height: 920 },
      locale: "ar-EG",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    await page.goto("/families");
    const preview = page.locator("#sharing-preview");
    const toggle = page.locator(".public-desktop-nav .menu-language");
    await toggle.click();
    await preview
      .getByRole("heading", { name: "جرّب المشاركة العائلية" })
      .waitFor();
    assert.equal(await preview.getAttribute("dir"), "rtl");
    await preview.getByLabel("تقويم الدراسة").check();
    await preview.locator("select").selectOption("1");
    assert.equal(await preview.getByLabel("تقويم الدراسة").isChecked(), false);
    await preview.locator("select").selectOption("0");
    await preview
      .getByRole("button", { name: "إلغاء كل أذونات ولي الأمر هذا" })
      .click();
    await preview.getByText("لا توجد سجلات مشتركة.").waitFor();
    await page.setViewportSize({ width: 360, height: 800 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= 360),
    );
    for (const path of publicPaths) {
      await page.goto(path);
      const title = page.locator("main h1:visible").first();
      await title.waitFor();
      await page.waitForFunction(() =>
        document.querySelector("main h1")?.closest('[lang="ar"]'),
      );
      assert.match(await title.innerText(), /[\u0600-\u06ff]/, path);
      const previewCopy = await page.locator("main").innerText();
      assert.doesNotMatch(
        previewCopy,
        /Interactive preview|Questions per module|Plan the next session|Explore what each connected role|Choose a topic and question count|Full practice exam|Build a skill|Document guide|Planned pricing|Live guide search|Practice the Digital SAT module structure/i,
        path,
      );
      await page.evaluate(() => document.fonts.ready);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= 360),
        path,
      );
    }
    await page.goto("/help");
    const guides = page.locator(".help-center");
    const search = guides.getByRole("searchbox");
    const accountHelp = guides
      .locator("summary")
      .filter({ hasText: "إعادة تعيين كلمة المرور" });
    await accountHelp.waitFor();
    assert.equal(await guides.locator("summary").count(), 17);
    for (const topic of [
      "إعادة تعيين كلمة المرور",
      "سجل الاختبارات",
      "الانضمام إلى صف",
    ]) {
      await guides.getByRole("button", { name: topic, exact: true }).click();
      assert.equal(await search.inputValue(), topic);
      await guides.locator("summary").first().waitFor();
    }
    await search.fill("اعادة تعيين كَلِمَة المرور");
    await accountHelp.press("Enter");
    await guides.getByText(/صندوق الوارد ومجلد الرسائل/).waitFor();
    assert.equal(await guides.locator("summary").count(), 1);
    await page.goto("/?entry=login");
    await page.getByRole("heading", { name: "مرحبًا بعودتك" }).waitFor();
    for (const [role, n] of Object.entries({
      student: 23,
      teacher: 13,
      parent: 8,
      center: 9,
      admin: 15,
    })) {
      await page.goto("about:blank");
      await page.context().clearCookies();
      await page.setViewportSize({ width: 1440, height: 920 });
      const [name, value] = jars.get(role).split(";")[0].split("=");
      await page
        .context()
        .addCookies([
          { name, value, url: base, httpOnly: true, sameSite: "Lax" },
        ]);
      await page.goto("/");
      await page.locator(".role-layout").waitFor();
      await page.locator(".nav[dir=rtl]").waitFor();
      const nav = page.locator(".nav-group-items .nav-btn");
      await nav.first().waitFor({ state: "attached" });
      assert.equal(await nav.count(), n);
      for (let i = 0; i < n; i++) {
        const dest = nav.nth(i),
          group = dest.locator("../..").locator(".nav-group-toggle");
        if ((await group.getAttribute("aria-expanded")) === "false")
          await group.click();
        const target = await dest.innerText();
        await dest.click();
        await page.waitForFunction(
          (i) =>
            document
              .querySelectorAll(".nav-group-items .nav-btn")
              [i]?.getAttribute("aria-current") === "page",
          i,
        );
        await page
          .locator("#workspace-main-content")
          .locator("h2:visible,h3:visible")
          .first()
          .waitFor();
        await page.waitForTimeout(240);
        assert.equal(
          await page.locator("#workspace-main-content").getAttribute("dir"),
          "rtl",
        );
        const heading = await page.locator("h1:visible").first().innerText();
        if (target === "ربط أولياء الأمور" || target === "دعوات المراكز")
          await page.getByText("الموافقة قرارك دائمًا.").waitFor();
        const draft = page
          .locator("summary")
          .filter({ hasText: "مسودة للمراجعة" })
          .first();
        if (await draft.isVisible()) {
          await draft.click();
          const panel = draft.locator("..");
          await panel
            .getByRole("button", { name: "تأكيد وإنشاء المسودة" })
            .waitFor();
          assert.equal(await panel.getAttribute("dir"), "rtl");
        }
        await page.setViewportSize({ width: 360, height: 800 });
        await page.waitForTimeout(170);
        const width = await page.evaluate(
          () => document.documentElement.scrollWidth,
        );
        await page.setViewportSize({ width: 1440, height: 920 });
        results.push({
          role,
          target,
          heading,
          width,
          arabic: /[\u0600-\u06ff]/.test(target),
        });
        if (width > 360) console.log("OVERFLOW", target, width);
      }
      console.log("RTL", role, n);
    }
    assert.equal(results.length, 68);
    assert.ok(results.every((x) => x.width <= 360 && x.arabic));
  } finally {
    await browser.close();
  }
}
