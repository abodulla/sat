import assert from "node:assert/strict";
import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { switchStudentWorkspace, visitStudentWorkspacePages } from "./test-student-workspaces-browser.mjs";
import { checkStaffReviewRecovery } from "./test-workspace-roles-recovery.mjs";

export const publicPaths = [
  "/",
  "/digital-sat",
  "/students",
  "/teachers",
  "/families",
  "/resources",
  "/about",
  "/pricing",
  "/privacy",
  "/terms",
  "/refunds",
  "/help",
];
const sizes = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 820, height: 1024 },
  mobile: { width: 360, height: 800 },
};

async function checkBrand(surface, theme) {
  const logo = surface.getByRole("img", { name: "SAT Studio", exact: true });
  const rendered = await logo.evaluate(async image => {
    await image.decode();
    const { width, height } = image.getBoundingClientRect();
    return {
      src: image.getAttribute("src"),
      scheme: getComputedStyle(image).colorScheme,
      width, height,
      ratio: image.naturalWidth / image.naturalHeight,
    };
  });
  assert.equal(rendered.src, "/sat-studio.svg");
  if (theme) assert.equal(rendered.scheme, theme);
  assert.ok(rendered.width > 0 && Math.abs(rendered.width / rendered.height - rendered.ratio) < 0.03,
    "The SAT Studio logo must load at its natural proportions.");
}

export async function runPlatformPagesBrowser({ base, cookies, supportEmail, siblingCookie, connectFamily }) {
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
  const browser = await chromium.launch({ headless: true });
  const issues = [];
  const overflows = [];
  const artifactDir = process.env.SAT_TEST_ARTIFACT_DIR;
  if (artifactDir) await mkdir(artifactDir, { recursive: true });
  const capture = async (page, name) => {
    if (artifactDir)
      await page.screenshot({
        path: join(artifactDir, name + ".png"),
        fullPage: true,
        animations: "disabled",
      });
  };
  const checkWidth = async (page, label) => {
    const dimensions = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    if (dimensions.page <= dimensions.viewport + 2) return;
    const elements = await page.locator("body *").evaluateAll((nodes) =>
      nodes
        .filter(
          (node) => node.getBoundingClientRect().right > window.innerWidth + 2,
        )
        .slice(0, 8)
        .map((node) => `${node.tagName}.${node.className}`),
    );
    overflows.push({ label, ...dimensions, elements });
  };
  const open = async (viewport, cookie, locale = process.env.SAT_BROWSER_LOCALE ?? "ar-EG") => {
    const context = await browser.newContext({ baseURL: base, viewport, locale, timezoneId: "UTC" });
    if (locale === "ar-EG") await context.addInitScript(origin => {
      // The initial blank document has an opaque origin in some Chromium builds.
      if (location.origin === origin) localStorage.setItem("sat:menus:language", "ar");
    }, new URL(base).origin);
    if (cookie) {
      assert.match(cookie, /^sat_session_next=/);
      const pair = cookie.split(";")[0];
      await context.addCookies([
        {
          name: "sat_session_next",
          value: pair.slice(pair.indexOf("=") + 1),
          url: base,
        },
      ]);
    }
    const page = await context.newPage();
    page.on("pageerror", (error) =>
      issues.push(`${new URL(page.url()).pathname}: ${error.message}`),
    );
    return { context, page };
  };
  async function compareLocales(cookie, path, ready, selector) {
    const snapshots = [];
    for (const locale of ["en-US", "ar-EG"]) {
      const { context, page } = await open(sizes.desktop, cookie, locale);
      try {
        await page.goto(path);
        await page.locator(ready).first().waitFor();
        assert.equal(await page.evaluate(() => navigator.language), locale);
        assert.equal(await page.locator("html").getAttribute("lang"), "en");
        assert.equal(await page.locator('html[dir="rtl"],[lang="ar"],.menu-language,option[value="ar"]').count(), 0);
        assert.equal(await page.getByLabel(/preferred language/i).count(), 0);
        const labels = await page.locator(selector).allTextContents();
        assert.ok(labels.length > 0);
        assert.doesNotMatch(labels.join(" "), /\p{Script=Arabic}/u);
        const snapshot = { labels };
        if (path === "/?view=add-test") {
          const field = page.getByLabel("Test date", { exact: true });
          await field.fill("2024-02-29");
          assert.equal(await field.inputValue(), "02/29/2024");
          await field.press("Alt+ArrowDown");
          const calendar = page.getByRole("dialog", { name: "Choose a date" });
          await calendar.getByRole("button", { name: "Feb 29, 2024" }).waitFor();
          assert.equal(await calendar.locator("select").first().locator("option:checked").innerText(), "February");
          snapshot.weekdays = await calendar.locator("small").allTextContents();
          assert.deepEqual(snapshot.weekdays, ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]);
          await page.setViewportSize(sizes.mobile);
          await checkWidth(page, locale + " calendar");
          await calendar.getByRole("button", { name: "Feb 28, 2024" }).click();
          assert.equal(await field.inputValue(), "02/28/2024");
        }
        const expiresAt = Date.UTC(2090, 6, 12, 17, 6);
        if (cookie === cookies.admin) {
          await page.route("**/api/admin/users?email=*", route => route.fulfill({ json: {
            user: { id: "staff", name: "ليلى أحمد", role: "center", email: "staff@example.test",
              createdAt: "2024-02-29T12:00:00Z", staffExpiresAt: expiresAt }, audit: [],
          }}));
          await page.goto("/?view=admin-users");
          await page.getByLabel("Registered email").fill("staff@example.test");
          await page.getByRole("button", { name: "Find user" }).click();
          snapshot.expiry = await page.getByText(/^Staff access expires /).innerText();
          assert.equal(await page.locator("#admin-user-name").inputValue(), "ليلى أحمد");
        }
        if (cookie === cookies.instructor) {
          await page.route("**/api/center/staff", route => route.fulfill({ json: {
            duties: [{ id: "room", grantId: "duty", center: "Center", name: "Algebra", expiresAt, scopes: ["schedule"] }],
          }}));
          await page.goto("/?view=instructor-centers");
          snapshot.expiry = await page.locator("summary").filter({ hasText: "Expires" }).innerText();
        }
        if (snapshot.expiry) assert.match(snapshot.expiry, /7\/12\/2090, 5:06:00\sPM/);
        snapshots.push(snapshot);
      } finally {
        await context.close();
      }
    }
    assert.deepEqual(snapshots[0], snapshots[1], "English labels must match in both locales on " + path);
  }

  const openDrawer = async (page) => {
    const toggle = page.locator(".mobile-menu");
    if (
      (await toggle.isVisible()) &&
      (await toggle.getAttribute("aria-expanded")) === "false"
    )
      await toggle.click();
  };
  const checkLastEntry = async (page, lastEntry) => {
    await lastEntry.focus();
    await page.waitForFunction(() => {
      const button = document.activeElement;
      const rect = button.getBoundingClientRect();
      return button.closest("#workspace-navigation") && rect.left >= 0 && rect.top >= 0 && rect.bottom <= innerHeight &&
        button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
    });
    assert.ok(await lastEntry.evaluate(button => button === document.activeElement));
  };
  const dismissDrawer = async (page, lastEntry) => {
    await lastEntry.press("Escape");
    await page.locator('#workspace-navigation[role="dialog"]').waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.activeElement?.id), "workspace-mobile-toggle");
  };
  const testHelp = async (page) => {
    const input = page.getByRole("searchbox", { name: "Search guides" });
    await input.fill("password reset");
    const article = page
      .locator(".help-center summary")
      .filter({ hasText: "password reset link" });
    await input.press("Enter");
    assert.equal(await article.evaluate(node => node === document.activeElement), true);
    // A pending shell focus change must not steal the next keystroke.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
    assert.ok(await article.evaluate(node => node === document.activeElement));
    await page.keyboard.press("Enter");
    assert.equal(await article.locator("..").getAttribute("open"), "");
    if (new URL(page.url()).pathname === "/help") {
      const login = article.locator("..").getByRole("link", { name: "Go to sign in" });
      assert.equal(await login.getAttribute("href"), "/?entry=login");
    }
    await article.press("Space");
    assert.equal(await article.locator("..").getAttribute("open"), null);
    await input.fill("refund");
    await page.getByRole("button", { name: "Jump to first guide" }).click();
    assert.ok(await page.locator(".help-center summary", { hasText: "refund or billing review" })
      .evaluate(node => node === document.activeElement));
    for (const [query, question] of [
      ["mini exam", "How do I practice one section or take a mini exam?"],
      ["forgotten password", "password reset link"],
      ["class code", "join a classroom"],
      ["lost changes", "saving pauses"],
      ["unscheduled task", "add one task"],
    ]) {
      await input.fill(query);
      await page.locator(".help-center summary", { hasText: question }).waitFor();
    }
    await input.fill("staff approvals?");
    await page.locator(".help-center summary", { hasText: "Who reviews staff requests?" }).waitFor();
    await page.getByRole("button", { name: "Clear your search" }).press("Enter");
    assert.equal(await input.inputValue(), "");
    await input.fill("stop sharing");
    assert.equal(await page.locator(".help-center__topics, .help-center__actions").count(), 0);
    await page.locator(".help-center summary", { hasText: "stop sharing with a parent" }).waitFor();
    await input.press("Escape");
    assert.equal(await input.inputValue(), "");
    await input.fill("???");
    await page.getByText("No guides match your search.", { exact: false }).waitFor();
    await input.fill("no-such-sat-guide");
    await page.getByText("No guides match your search.", { exact: false }).waitFor();
    assert.equal(await page.locator(".help-center summary").count(), 0);
    await page.getByRole("button", { name: "Clear your search" }).click();
    assert.equal(await input.inputValue(), "");
    assert.equal(await input.evaluate(node => node === document.activeElement), true);
    await page
      .getByRole("navigation", { name: "Help topics" })
      .getByRole("link", { name: "Classrooms and permissions" })
      .click();
    assert.equal(new URL(page.url()).hash, "#classrooms");
    await page.waitForFunction(() => document.activeElement?.id === "classrooms");
    await page.locator("#classrooms").getByRole("button", { name: "Back to search" }).press("Enter");
    assert.ok(await input.evaluate(node => node === document.activeElement));
    await input.fill("monthly report approval");
    await input.press("Enter");
    await page.keyboard.press("Space");
    const monthly = page.locator("#progress-reports details[open]");
    await monthly.getByText(/Approval does not send email/).waitFor();
    await monthly.locator("summary").press("Enter");
    await page.locator("#progress-reports").getByRole("button", { name: "Back to search" }).click();
    assert.equal(await input.inputValue(), "monthly report approval");
    await input.press("Escape");
    // Clear the in-page fragment so subsequent actions exercise the actual workspace.
    await page.evaluate(() =>
      history.replaceState(null, "", location.pathname + location.search),
    );
  };

  // Compare rendered surfaces with the live theme token, rather than merely
  // checking that a stylesheet was imported. This catches route-specific
  // cascade regressions in either palette.
  const checkPlatinumSurfaces = async (page, label, loading = false) => {
    const result = await page.locator(".public-landing").evaluate(root => {
      const probe = document.createElement("div");
      probe.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
      root.appendChild(probe);
      probe.style.background = "var(--platinum-card)";
      const expected = getComputedStyle(probe).backgroundImage;
      probe.style.background = "var(--platinum-card-fill)";
      const expectedHeader = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const cards = Array.from(root.querySelectorAll('[data-platinum-surface="card"]'));
      const mismatches = cards.filter(card => getComputedStyle(card).backgroundImage !== expected)
        .map(card => ({ tag: card.tagName, className: card.className }));
      const header = root.querySelector(".public-header");
      return { expected, count: cards.length, mismatches, headerMatches: !header || getComputedStyle(header).backgroundColor === expectedHeader };
    });
    assert.match(result.expected, /linear-gradient/, label + ": shared glass gradient");
    assert.ok(result.count >= (loading ? 1 : 2), label + ": missing themed surfaces");
    assert.deepEqual(result.mismatches, [], label + ": inconsistent glass surfaces");
    assert.equal(result.headerMatches, true, label + ": inconsistent navigation surface");
  };
  const testPlatinumEditorial = async (page,path) => {
    const region = name => page.getByRole("region",{name,exact:true});
    if(path==="/digital-sat"){
      const demo=region("Explore the exam");
      await demo.getByRole("button",{name:"Math",exact:true}).click();
      await demo.getByText("35 min",{exact:true}).waitFor();
      await demo.getByRole("button",{name:"Flag for review",exact:true}).click();
      assert.match(await demo.getByRole("status").innerText(),/marked for review/);
      await demo.getByRole("button",{name:"Reading & Writing",exact:true}).click();
      await demo.getByText("32 min",{exact:true}).waitFor();
      assert.match(await demo.getByRole("status").innerText(),/No example question flagged/);
    }else if(path==="/students"){
      const demo=region("Build a study routine");
      await demo.getByRole("checkbox",{name:"Practice a topic",exact:true}).check();
      assert.equal(await demo.getByRole("status").innerText(),"1 of 3 complete");
    }else if(path==="/teachers"){
      const demo=region("Build a sample assignment");
      await demo.getByLabel("Practice topic").selectOption("Grammar");
      await demo.getByLabel("Sample question count").selectOption("15");
      assert.match(await demo.getByRole("status").innerText(),/Grammar practice[\s\S]*15 questions/);
    }else if(path==="/families"){
      const demo=region("Understand approved access");
      await demo.getByRole("button",{name:"Learning center",exact:true}).click();
      await demo.getByText("Classroom approval",{exact:true}).waitFor();
      assert.equal(await demo.getByRole("link",{name:"Permission details"}).getAttribute("href"),"#center-operations");
    }else if(path==="/resources"){
      const demo=region("Try a skill check");
      await demo.getByRole("button",{name:"4",exact:true}).click();
      assert.match(await demo.getByRole("status").innerText(),/Correct!/);
      await demo.getByRole("button",{name:"Reading & Writing",exact:true}).click();
      await demo.getByRole("button",{name:"are",exact:true}).click();
      assert.match(await demo.getByRole("status").innerText(),/Correct!/);
    }else if(path==="/about"){
      const demo=region("Find your workspace");
      await demo.getByRole("button",{name:"Teachers",exact:true}).click();
      assert.equal(await demo.getByRole("link",{name:"Explore Teachers",exact:true}).getAttribute("href"),"/teachers");
    }else if(path==="/pricing"){
      const demo=region("Explore planned passes");
      await demo.getByRole("button",{name:"Feedback Pass Plus",exact:true}).click();
      await demo.getByText("Three reviews",{exact:true}).waitFor();
      assert.doesNotMatch(await page.locator("body").innerText(), /EGP\s*(499|1,?299)/i);
      await demo.getByText("90 days",{exact:true}).waitFor();
      await demo.getByText("Checkout remains closed",{exact:true}).waitFor();
    }else if(["/privacy","/terms","/refunds"].includes(path)){
      const demo=region("Find the information you need");
      const section=demo.locator('a[href="#policy-1"]');
      await section.click();
      await page.waitForURL(url=>url.hash==="#policy-1");
      assert.equal(new URL(page.url()).hash,"#policy-1");
      await page.locator("#policy-1").waitFor();
    }else if(path==="/help"){
      const demo=region("Find an answer");
      const input = page.getByRole("searchbox", { name: "Search guides" });
      for (const [term, topic, question] of [
        ["Password reset", "Accounts and sign-in", "password reset link"],
        ["Exam history", "Practice and exams", "resume an exam"],
        ["Join a classroom", "Classrooms and permissions", "join a classroom"],
      ]) {
        await demo.getByRole("button", { name: term, exact: true }).click();
        assert.equal(await input.inputValue(), term.toLowerCase());
        assert.ok(await input.evaluate(node => node === document.activeElement));
        await demo.getByRole("link", { name: topic, exact: true }).waitFor();
        await page.locator(".help-center summary", { hasText: question }).waitFor();
      }
      await input.fill("");
    }
  };

  try {
    await compareLocales(undefined, "/?entry=login", "#auth-password", ".auth-card h1, .auth-card label");
    await compareLocales(undefined, "/pricing", ".public-header", "main h1, main h2");
    await compareLocales(cookies.student, "/?view=add-test", "#test-date", "#workspace-main-content label");
    for (const [role, cookie] of Object.entries(cookies)) {
      await compareLocales(cookie, "/?view=settings", `.role-${role}[data-page="settings"] #workspace-main-content :is(h2,h3)`,
        "#workspace-navigation .nav-group-items button, .topbar h1");
    }
    console.log("PASS: English public, login, Gregorian calendar and five workspace labels match en-US and ar-EG.");
    if (cookies.student) {
      const student = await open(sizes.desktop, cookies.student);
      try {
        await student.page.goto("/", { waitUntil: "domcontentloaded" });
        await student.page.locator(".role-layout.role-student").waitFor();
        await visitStudentWorkspacePages(student.page, {
          artifactDir,
          reopen: async verify => {
            const fresh = await open(sizes.desktop, cookies.student);
            try {
              await verify(fresh.page);
            } finally {
              await fresh.context.close();
            }
          },
        });
      } finally {
        await student.context.close();
      }
    }
    const { context, page } = await open(sizes.desktop);
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    const sectionTargets = new Map();
    const publicIds = new Map();
    for (const [device, viewport] of Object.entries({
      ...sizes,
      narrow: { width: 320, height: 720 },
    })) {
      await page.setViewportSize(viewport);
      for (const path of publicPaths) {
        const response = await page.goto(path);
        assert.equal(response?.status(), 200, path);
        await page.locator("#public-main h1").waitFor();
        const publicCopy = await page.evaluate(() => [
          document.title, document.body.innerText,
          ...Array.from(document.querySelectorAll('meta[content]'), node => node.content),
          ...Array.from(document.querySelectorAll('script[type="application/ld+json"]'), node => node.textContent),
          ...Array.from(document.querySelectorAll('img[alt]'), node => node.alt),
        ].join("\n"));
        assert.doesNotMatch(publicCopy, /(?:EGP\s*(?:499|1,?299)\b|\b(?:499|1,?299)\s*EGP)/i, path);
        if (device === "desktop") {
          publicIds.set(path, await page.locator("[id]").evaluateAll(nodes => nodes.map(node => node.id)));
        }
        const links = await page
          .locator("a[href]")
          .evaluateAll((anchors) =>
            anchors.map((anchor) => ({
              href: anchor.getAttribute("href"),
              origin: new URL(anchor.href).origin,
              path: new URL(anchor.href).pathname,
              targetExists:
                !anchor.hash ||
                Boolean(document.getElementById(anchor.hash.slice(1))),
            })),
          );
        for (const link of links) {
          if (link.href.startsWith("#"))
            assert.equal(link.targetExists, true, `${path} ${link.href}`);
          if (link.origin === new URL(base).origin) {
            assert.ok(publicPaths.includes(link.path), `${path} links to unexpected public route ${link.href}`);
            const target = new URL(link.href, page.url());
            if (target.hash && target.pathname !== path)
              sectionTargets.set(link.href, target);
          }
        }
        if(path==="/families"){
          const labels = page.locator("#parent-linking article strong, #center-operations article strong");
          const heights = await labels.evaluateAll(nodes => nodes.map(node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return [node.innerText, range.getClientRects().length];
          }));
          assert.ok(heights.length >= 10, "Permission previews should include all labels");
          assert.deepEqual(heights.filter(([, lines]) => lines > 2), [], device + " permission labels");
          const preview=page.locator("#sharing-preview");
          await preview.getByLabel("Scores",{exact:true}).check();
          await preview.locator("select").selectOption("1");
          await preview.getByText("No shared records.").waitFor();
          await preview.getByLabel("Calendar",{exact:true}).check();
          await preview.locator("select").selectOption("0");
          assert.equal(await preview.getByLabel("Calendar",{exact:true}).isChecked(),false);
          assert.equal(await preview.getByLabel("Scores",{exact:true}).isChecked(),true);
          await preview.getByRole("button",{name:"Revoke all for this guardian"}).click();
          await preview.getByText("No shared records.").waitFor();
          if(device==="desktop"){
            assert.equal(await page.locator(".menu-language").count(),0);
            await preview.locator("select").selectOption("1");
            assert.equal(await preview.getByLabel("Calendar",{exact:true}).isChecked(),true);
            assert.equal(await preview.getByLabel("Scores",{exact:true}).isChecked(),false);
            await preview.getByRole("button",{name:"Revoke all for this guardian"}).click();
            await preview.getByText("No shared records.").waitFor();
            await preview.locator("select").selectOption("0");
            await preview.getByText("No shared records.").waitFor();
          }
        }
        if (path === "/pricing") {
          await page.getByText("These passes are planned offers. Checkout is in testing and live purchases are closed.", { exact: true }).waitFor();
          const purchaseAction = /^(?:buy|purchase|checkout|pay now|subscribe)\b/i;
          assert.equal(await page.getByRole("link", { name: purchaseAction }).count(), 0, "Pricing must not link to checkout before approval");
          assert.equal(await page.getByRole("button", { name: purchaseAction }).count(), 0, "Pricing must not offer live purchases before approval");
        }
        await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "light");
        await checkPlatinumSurfaces(page, "light " + path + " " + device);
        if (device === "desktop") await testPlatinumEditorial(page,path);
        await checkWidth(page, `public ${path} ${device}`);
        if (device === "desktop" || ["/", "/families", "/pricing", "/privacy", "/terms", "/refunds", "/help"].includes(path))
          await capture(page, `public-${path.slice(1) || "home"}-${device}`);
      }
    }
    for (const [href, target] of sectionTargets) {
      assert.ok(publicIds.get(target.pathname)?.includes(target.hash.slice(1)), "Missing cross-page section " + href);
    }
    // Platinum Motion acceptance: both public palettes, persistence, actual motion,
    // manual pause/resume, OS reduced motion and narrow mobile overflow.
    await page.setViewportSize(sizes.desktop);
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/students");
    const root = page.locator(".public-landing");
    const toggle = page.locator(".public-theme-toggle");
    await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "light");
    assert.equal(await root.evaluate(node => getComputedStyle(node).backgroundColor), "rgb(250, 250, 248)");
    await toggle.click();
    await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "dark");
    assert.equal(await root.evaluate(node => getComputedStyle(node).backgroundColor), "rgb(16, 17, 18)");
    for (const viewport of [sizes.desktop, { width: 320, height: 720 }]) {
      await page.setViewportSize(viewport);
      for (const path of publicPaths) {
        assert.equal((await page.goto(path))?.status(), 200, path);
        await page.locator("#public-main h1").waitFor();
        await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "dark");
        assert.equal(await root.evaluate(node => getComputedStyle(node).colorScheme), "dark", path);
        assert.equal(await root.evaluate(node => getComputedStyle(node).backgroundColor), "rgb(16, 17, 18)", path);
        assert.equal(await page.locator(".public-ambient__sphere").count(), 3, path);
        assert.equal(await page.locator(".public-ambient__wave").count(), 2, path);
        await checkPlatinumSurfaces(page, "dark " + path + " " + viewport.width);
        if(viewport.width===sizes.desktop.width) {
          await testPlatinumEditorial(page,path);
          await capture(page, "platinum-dark-" + (path.slice(1) || "home"));
        }
        await checkWidth(page, `platinum dark ${path} ${viewport.width}`);
      }
    }
    // Hold the real session request to inspect the genuine full-page loader.
    const checkHomepage = async (theme) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      let releaseSession;
      const sessionGate = new Promise(resolve => { releaseSession = resolve; });
      await page.route("**/api/auth/me", async route => {
        await sessionGate;
        await route.continue();
      }, { times: 1 });
      try {
        await page.goto("/");
        const loader = page.locator(".public-landing[aria-busy=true]");
        await loader.getByText("Preparing your workspace…").waitFor();
        await page.waitForFunction(expected => document.documentElement.dataset.publicTheme === expected, theme);
        assert.equal(await loader.evaluate(node => getComputedStyle(node).colorScheme), theme);
        assert.equal(await loader.getByText("SAT Studio", { exact: true }).count(), 1);
        await page.waitForFunction(() => {
          const screen = document.querySelector(".public-landing[aria-busy=true]");
          return matchMedia("(prefers-reduced-motion: reduce)").matches &&
            screen?.getAnimations({ subtree: true }).length === 0;
        });
        await checkPlatinumSurfaces(page, "loader " + theme, true);
        await capture(page, "platinum-loader-" + theme);
      } finally {
        releaseSession();
        await page.emulateMedia({ reducedMotion: "no-preference" });
      }
      await page.locator("#public-main h1").waitFor();
      assert.equal(await page.locator(".public-landing[aria-busy=true]").count(), 0);
      await checkBrand(page.locator(".public-header"), theme);
      await checkBrand(page.locator(".public-footer"), theme);
      const preview = page.getByRole("region", { name: "Interactive study preview" });
      await preview.getByRole("button", { name: "3", exact: true }).click();
      assert.match(await preview.getByRole("status").innerText(), /Try again/);
      await preview.getByRole("button", { name: "4", exact: true }).click();
      assert.match(await preview.getByRole("status").innerText(), /Correct!/);
      await preview.getByRole("button", { name: "Exam", exact: true }).click();
      await preview.getByText("134 min of testing", { exact: true }).waitFor();
      await preview.getByRole("button", { name: "Plan", exact: true }).click();
      await preview.getByRole("checkbox", { name: "Review algebra mistakes" }).check();
      assert.equal(await preview.getByRole("status").innerText(), "1 of 3 complete");
      await preview.getByRole("checkbox", { name: "Review algebra mistakes" }).uncheck();
      assert.equal(await preview.getByRole("status").innerText(), "0 of 3 complete");
      await checkWidth(page, "platinum homepage interactive " + theme);
      await capture(page, "platinum-homepage-" + theme);
    };
    await page.setViewportSize(sizes.desktop);
    await checkHomepage("dark");
    await page.locator(".public-theme-toggle").click();
    await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "light");
    await page.setViewportSize({ width: 320, height: 720 });
    await checkHomepage("light");
    await page.locator(".public-theme-toggle").click();
    await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "dark");
    await page.setViewportSize(sizes.desktop);
    await page.goto("/students");
    const wave = page.locator(".public-ambient__wave--back");
    await page.waitForFunction(() => document.querySelector(".public-ambient__wave--back")?.getAnimations().some(animation => animation.playState === "running"));
    const initialTime = await wave.evaluate(node => Number(node.getAnimations()[0].currentTime));
    await page.waitForFunction(time => Number(document.querySelector(".public-ambient__wave--back")?.getAnimations()[0]?.currentTime) > time + 30, initialTime);
    await page.getByRole("button", { name: "Pause background motion" }).click();
    assert.equal(await wave.evaluate(node => getComputedStyle(node).animationPlayState), "paused");
    await page.reload();
    await page.getByRole("button", { name: "Resume background motion" }).waitFor();
    assert.equal(await wave.evaluate(node => getComputedStyle(node).animationPlayState), "paused");
    await page.getByRole("button", { name: "Resume background motion" }).click();
    assert.equal(await wave.evaluate(node => getComputedStyle(node).animationPlayState), "running");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => {
      const element = document.querySelector(".public-ambient__wave--back");
      return element && getComputedStyle(element).animationName === "none";
    });
    await page.locator(".public-motion-toggle").waitFor({ state: "hidden" });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await toggle.click();
    await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "light");
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/help");
    await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "light");
    console.log("PASS: Platinum public themes, all 12 dark routes, live motion, persistence and reduced-motion controls.");
    await testHelp(page);
    assert.equal(await page.locator(".help-center details button").count(), 0);
    await page.getByRole("link", { name: "Support contact" }).click();
    assert.equal(new URL(page.url()).hash, "#contact-support");
    assert.equal(await page.getByRole("link", { name: supportEmail }).getAttribute("href"), `mailto:${supportEmail}`);
    await page.goto("/");
    await page.locator("#public-main h1").waitFor();
    await page.keyboard.press("Tab");
    await page.getByRole("link", { name: "Skip to main content" }).press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "public-main");
    const menuTrigger = page.locator(".public-mobile-navigation summary");
    assert.equal(await menuTrigger.innerText(), "Menu");
    await menuTrigger.press("Enter");
    const mobileWebsite = page.getByRole("navigation", { name: "Mobile website" });
    await mobileWebsite.waitFor();
    await checkWidth(page, "public mobile menu open at 320px");
    await page.setViewportSize({ width: 640, height: 320 });
    const lastAction = mobileWebsite.getByRole("button", { name: "Create account" });
    await lastAction.focus();
    assert.ok(await lastAction.evaluate(node => {
      const box = node.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight;
    }), "The final menu action must fit in landscape");
    await page.keyboard.press("Tab");
    await mobileWebsite.waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 320, height: 720 });
    await menuTrigger.press("Enter");
    await mobileWebsite.getByRole("link", { name: "Students" }).focus();
    await page.keyboard.press("Escape");
    await mobileWebsite.waitFor({ state: "hidden" });
    assert.equal(await menuTrigger.evaluate(node => node === document.activeElement), true);
    await menuTrigger.press("Enter");
    await mobileWebsite.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("heading", { level: 1, name: "Create your account" }).waitFor();

    await checkBrand(page.locator(".platinum-auth-header"), "light");
    await page.goto("/?entry=login");
    await page.getByRole("heading", { level: 1, name: "Welcome back" }).waitFor();
    await checkBrand(page.locator(".platinum-auth-header"), "light");
    await page.getByRole("button", { name: "Resend verification email" }).click();
    const address = page.locator("#verification-email");
    await address.fill("invalid-email");
    await address.press("Enter");
    assert.ok(await address.evaluate(input => input.validity.typeMismatch && input === document.activeElement));
    await address.fill("pending@example.test");
    const resend = page.waitForResponse("**/api/auth/resend-verification");
    await address.press("Enter");
    assert.deepEqual((await resend).request().postDataJSON(), { email: "pending@example.test" });
    await page.getByRole("button", { name: "Back to sign in" }).click();
    await page.getByRole("link", { name: "Account help" }).click();
    await page.locator("#accounts").waitFor();
    await page.route("**/api/auth/me", route => route.fulfill({
      json: { user: null, cloudEnabled: true, emailDelivery: "unavailable" },
    }), { times: 1 });
    await page.goto("/?entry=login");
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.getByText(/Password recovery is currently unavailable/).waitFor();
    assert.ok(await page.getByRole("button", { name: "Send recovery link" }).isDisabled());
    assert.equal(await page.getByText(/We'll send a secure/).count(), 0);
    await context.close();

    const helpDestinations = {
      student: [
        ["Open Practice", "Practice"],
        ["View SAT Exams", "SAT Exams"],
        ["Find assignments", "Assignments"],
        ["Manage parent connections", "Parent Connections"],
      ],
      instructor: [["Open My Classrooms", "My Classrooms"], ["Create or review assignments", "Assignments & Quizzes"]],
      parent: [["View My Children", "My Children"], ["Open Plans & Gifts", "Plans & Gifts"]],
      center: [["View instructors", "Instructors"], ["Open Center Classrooms", "Center Classrooms"]],
      admin: [["Manage accounts", "User Management"], ["Review access requests", "Staff Approvals"]],
    };
    async function checkRole([role, cookie]) {
      const { context, page } = await open(sizes.desktop, cookie);
      page.setDefaultTimeout(30000);
      await page.goto("/");
      const layout = page.locator(".role-layout");
      const main = page.locator("#workspace-main-content");
      const topbar = page.locator(".topbar");
      const sidebar = page.locator("#workspace-navigation");
      await layout.waitFor();
      assert.equal(await page.locator('.menu-language,[dir="rtl"],[lang="ar"]').count(), 0);
      await checkBrand(sidebar);
      const nav = sidebar.getByRole("navigation", { name: "Main navigation" });
      const heading = (name) => topbar.getByRole("heading", { level: 1, name, exact: true });
      await nav.getByRole("button", { name: "Overview", exact: true }).click();
      if (role === "student") {
        await page.route("**/api/access-requests", route => route.fulfill({
          status: 503, json: { error: "Staff status unavailable" },
        }), { times: 1 });
      }
      await topbar.getByRole("button", { name: /Open settings for/ }).click();
      await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");
      await heading(role === "student" ? "Profile & Settings" : "Settings").waitFor();
      assert.equal(new URL(page.url()).searchParams.get("view"), "settings");
      if (role === "student") {
        const access = main.getByRole("region", { name: "Request staff access" });
        await access.getByRole("alert").filter({ hasText: "Staff status unavailable" }).waitFor();
        assert.equal(await access.getByRole("button", { name: /Request instructor access/ }).count(), 0);
        const retried = page.waitForRequest("**/api/access-requests");
        await access.getByRole("button", { name: "Refresh status" }).click();
        const account = (await retried).headers()["x-sat-account"];
        assert.ok(account);
        const staffAction = method => page.waitForResponse(response =>
          response.url().endsWith("/api/access-requests") && response.request().method() === method &&
          response.request().headers()["x-sat-account"] === account && response.ok());
        const submitted = staffAction("POST");
        await access.getByRole("button", { name: "Request instructor access" }).click();
        const pending = (await (await submitted).json()).request;
        assert.equal(pending.status, "pending");
        await access.getByRole("button", { name: "Refresh status" }).click();
        await access.getByText("Instructor request pending").waitFor();
        const cancelled = staffAction("DELETE");
        await access.getByRole("button", { name: "Cancel request" }).click();
        const response = await cancelled;
        assert.equal(response.request().postDataJSON().expectedRequestId, pending.requestId);
        assert.equal((await response.json()).request.status, "cancelled");
        await access.getByText("Instructor request cancelled.").waitFor();
        assert.equal(await access.getByRole("status").filter({ hasText: /cancelled/i }).count(), 1);
        await page.route("**/api/workspace/backups", route => route.fulfill({
          status: 503, json: { error: "Snapshot list unavailable" },
        }), { times: 1 });
        await main.getByText("Data & recovery", { exact: true }).click();
        const backups = main.getByRole("region", { name: "Account recovery snapshots" });
        await backups.getByRole("alert").filter({ hasText: "Snapshot list unavailable" }).waitFor();
        assert.equal(await backups.getByText(/No account snapshots yet/).count(), 0);
        await backups.getByRole("button", { name: "Refresh", exact: true }).click();
        await backups.getByRole("button", { name: "Preview backup" }).first().waitFor();
        await page.setViewportSize({ width: 320, height: 740 });
        await checkWidth(page, "student recovery and staff requests");
        await capture(page, "student-settings-expanded-320");
        const previewButton = backups.getByRole("button", { name: /Preview backup for .* UTC/ }).first();
        await previewButton.press("Enter");
        const preview = backups.getByRole("region", { name: "Backup restore preview" });
        await preview.locator("h4:focus").waitFor();
        assert.equal(await previewButton.getAttribute("aria-expanded"), "true");
        await checkWidth(page, "student snapshot preview 320px");
        await preview.getByRole("textbox").fill("RESTOR");
        assert.equal(await preview.getByRole("button", { name: "Restore this backup" }).isDisabled(), true);
        await preview.getByRole("button", { name: "Close preview" }).press("Enter");
        assert.ok(await previewButton.evaluate(button => button === document.activeElement));
        await previewButton.press("Enter");
        await preview.locator("h4:focus").waitFor();
        assert.equal(await preview.getByRole("textbox").inputValue(), "");
        const confirmation = preview.getByRole("textbox");
        await confirmation.fill("RESTORE");
        assert.match(await confirmation.getAttribute("aria-describedby"), /snapshot-warning/);
        await confirmation.press("Escape");
        await preview.waitFor({ state: "hidden" });
        assert.ok(await previewButton.evaluate(button => button === document.activeElement));
        await previewButton.press("Enter");
        await preview.locator("h4:focus").waitFor();
        assert.equal(await confirmation.inputValue(), "");
        assert.ok(await preview.getByRole("button", { name: "Restore this backup" }).isDisabled());
        await capture(page, "student-backup-comparison-320");
        await preview.getByRole("button", { name: "Close preview" }).click();
        await page.setViewportSize(sizes.desktop);
      }
      await page.reload();
      await heading(role === "student" ? "Profile & Settings" : "Settings").waitFor();
      await page.goBack();
      await heading("Overview").waitFor();
      await page.goForward();
      await heading(role === "student" ? "Profile & Settings" : "Settings").waitFor();
      await page.goto(role === "admin" ? "/?view=practice" : "/?view=admin-users");
      await heading("Overview").waitFor();
      await page.waitForURL("/?view=dashboard");

      const overviewRequests = {
        admin: {
          url: "**/api/admin/overview",
          loading: "Loading administration overview",
          error: "Administration overview unavailable",
          content: ".dash-stats",
        },
        instructor: {
          url: "**/api/dashboard/instructor-review",
          loading: "Loading classroom overview",
          error: "Classroom overview unavailable",
          content: ".teaching-day, .instructor-overview-v4 .role-start",
        },
        parent: {
          url: "**/api/consent-links?kind=parent",
          loading: "Loading family connections",
          error: "Family connections unavailable",
          content: ".family-overview-metrics, .family-workspace .role-start",
        },
        center: {
          url: "**/api/consent-links?kind=center",
          loading: "Loading your center records",
          error: "Learning center records unavailable",
          content: ".role-operation-metrics, .center-workspace .role-start",
        },
      };
      if (overviewRequests[role]) {
        const { url, loading, error, content } = overviewRequests[role];
        // The guardian's first read starts after its subscription handshake.
        // Finish the old document before isolating the outage to the reload.
        const loaded = main.locator(content).first();
        await loaded.waitFor();
        let releaseFailure;
        const failure = new Promise(resolve => { releaseFailure = resolve; });
        const unavailable = async route => {
          await failure;
          await route.fulfill({ status: 503, json: { error: "Temporarily unavailable" } });
        };
        await page.route(url, unavailable);
        try {
          const failed = page.waitForResponse(response =>
            response.status() === 503 && response.url().endsWith(url.slice(2)),
          );
          await page.reload();
          const loadingStatus = main.getByRole("status").filter({ hasText: loading });
          await loadingStatus.waitFor();
          assert.equal(await main.locator(content).count(), 0);
          releaseFailure();
          await failed;
          const errorStatus = main.getByRole("alert").filter({ hasText: error });
          await errorStatus.waitFor();
          assert.equal(await main.locator(content).count(), 0);
          await page.unroute(url, unavailable);
          const received = page.waitForResponse(response =>
            response.ok() && response.url().endsWith(url.slice(2)),
          );
          await main.getByRole("button", { name: "Retry", exact: true }).click();
          await received;
          await errorStatus.waitFor({ state: "hidden" });
          await loadingStatus.waitFor({ state: "hidden" });
          await loaded.waitFor();
        } finally {
          releaseFailure();
          await page.unroute(url, unavailable);
        }
      }

      if (role === "instructor") {
        // An unavailable summary must not make the real roster look caught up.
        await page.route(overviewRequests.instructor.url, route =>
          route.fulfill({ status: 403, json: { error: "Review unavailable" } }), { times: 1 });
        await main.locator(".teaching-banner-quiet").click();
        await main.getByText(/Feedback summary unavailable/).waitFor();
        assert.equal(await main.locator(".instructor-feedback-clear").count(), 0);
        await main.locator(".teaching-banner-quiet").click();
        await main.getByText(/Feedback summary unavailable/).waitFor({ state: "hidden" });
      }
      const entries = await nav.locator(".nav-btn").allTextContents();
      const expected = {
        student: 23,
        instructor: 13,
        parent: 8,
        center: 9,
        admin: 15,
      };
      assert.equal(entries.length, expected[role], role);
      if (role === "student") {
        assert.equal(await sidebar.getByRole("button", { name: "Hide sidebar", exact: true }).count(), 0, "Student desktop navigation has no duplicate close control");
        await heading("Overview").waitFor();
      } else {
        assert.equal(await page.getByRole("button", { name: "Switch workspace", exact: true }).count(), 0);
      }
      await topbar.getByRole("button", { name: "Collapse navigation" }).click();
      await sidebar.waitFor({ state: "hidden" });
      await topbar.getByRole("button", { name: "Open navigation" }).click();
      await sidebar.waitFor({ state: "visible" });

      // A short landscape screen must leave every menu item reachable,
      // including when the account card and sign-out row occupy most of it.
      await page.setViewportSize({ width: 640, height: 320 });
      await openDrawer(page);
      const lastEntry = nav.locator(".nav-btn").last();
      await checkLastEntry(page, lastEntry);
      if (role === "student") await capture(page, "student-navigation-landscape");
      await dismissDrawer(page, lastEntry);
      await openDrawer(page);
      await checkLastEntry(page, lastEntry);
      await lastEntry.press("Enter");
      await heading(role === "student" ? "Profile & Settings" : "Settings").waitFor();
      await sidebar.waitFor({ state: "hidden" });

      await page.setViewportSize(sizes.tablet);
      await sidebar.waitFor({ state: "visible" });
      const clippedLabels = await nav.locator(".nav-btn > span:nth-child(2)").evaluateAll(labels =>
        labels.filter(label => {
          const menu = label.closest(".nav").getBoundingClientRect();
          const box = label.getBoundingClientRect();
          return !box.width || box.right > menu.right || label.scrollWidth > label.clientWidth + 1;
        }).map(label => label.textContent));
      assert.deepEqual(clippedLabels, [], role + " tablet menu must show full page names");

      for (const device of ["desktop", "mobile"]) {
        await page.setViewportSize(sizes[device]);
        for (const theme of ["light", "dark"]) {
          if ((await layout.getAttribute("data-workspace-theme")) !== theme) {
            await topbar
              .getByRole("button", { name: `Switch to ${theme} mode` })
              .click();
          }
          await page
            .locator(`.role-layout[data-workspace-theme="${theme}"]`)
            .waitFor();
          if (device === "mobile" && theme === "light") {
            await openDrawer(page);
            assert.equal(await sidebar.getAttribute("aria-modal"), "true");
            assert.equal(await page.locator(".role-layout .main").getAttribute("inert"), "");
            const close = sidebar.getByRole("button", { name: "Close menu" });
            await page.waitForFunction(() => document.activeElement?.classList.contains("sidebar-close"));
            await close.press("Shift+Tab");
            assert.equal(await sidebar.getByRole("button", { name: "Sign out" }).evaluate(node => node === document.activeElement), true);
            await page.keyboard.press("Tab");
            assert.equal(await close.evaluate(node => node === document.activeElement), true);
            const group = nav.locator(".nav-group").first();
            const widths = await group.evaluate((element) => ({
              group: element.clientWidth,
              links: element.querySelector(".nav-group-items").clientWidth,
            }));
            assert.equal(
              widths.links,
              widths.group,
              "Mobile navigation should use the full drawer width",
            );
            if (role === "student")
              await capture(page, "student-mobile-navigation");
            await sidebar
              .getByRole("button", { name: "Close menu" })
              .press("Escape");
            await sidebar.waitFor({ state: "hidden" });
            await page.waitForFunction(() => document.activeElement.id === "workspace-mobile-toggle");
          }
          if (role === "student") {
            const status = topbar.locator(".hybrid-topbar-sync");
            await status.getByText(/Cloud synced|Saved locally/).waitFor();
            assert.ok(await status.evaluate(node => node.clientWidth > 30 && getComputedStyle(node).clipPath === "none"));
          }
          for (const entry of entries) {
            const label = entry.trim();
            await openDrawer(page);
            const button = { name: label, exact: true };
            const destination = nav.getByRole("button", button);
            const group = nav.locator(".nav-group").filter({
              has: page.getByRole("button", { ...button, includeHidden: true }),
            });
            const toggle = group.locator(".nav-group-toggle");
            if ((await toggle.getAttribute("aria-expanded")) === "false")
              await toggle.click();
            await destination.click();
            await topbar
              .getByRole("heading", { level: 1, name: label, exact: true })
              .waitFor();
            await main.locator("h2:visible, h3:visible").first().waitFor();
            if (role === "admin" && label === "Platform Analytics") {
              const costs = main.getByRole("region",{name:"AI usage and estimated cost"});
              await costs.getByRole("heading",{name:"Workspace drafts"}).waitFor();
              await costs.getByText(/Estimated cost for priced responses/).first().waitFor();
            }
            // Measure populated content, even if the heading renders before the API responds.
            const studentCommunication = role === "student" && (label === "Messages" || label === "Notifications");
            if (studentCommunication) {
              const actions = label === "Messages"
                ? main.getByRole("button", { name: "Open classroom", exact: true })
                : main.getByRole("article").getByRole("button");
              await actions.first().waitFor();
            }
            const integrationScreen = role === "admin" && label === "Integrations";
            if (integrationScreen)
              await main.getByRole("button", { name: "Send delivery test" }).waitFor();
            await checkWidth(page, `${role} ${label} ${device} ${theme}`);
            const extraSize = device === "desktop" ? sizes.tablet : { width: 320, height: 720 };
            await page.setViewportSize(extraSize);
            await checkWidth(page, `${role} ${label} ${extraSize.width} ${theme}`);
            if (label === "Study Planner") {
              const agenda = main.getByRole("region", { name: "Next seven days" });
              const days = agenda.getByRole("button", { name: /tasks complete/ });
              assert.equal(await days.count(), 7);
              const rows = await days.evaluateAll(nodes => new Set(nodes.map(node => node.offsetTop)).size);
              assert.equal(rows, 1, "The weekly agenda should leave room for the checklist");
              await days.nth(1).press("Enter");
              assert.equal(await days.nth(1).getAttribute("aria-pressed"), "true");
              await agenda.getByRole("button", { name: "Today", exact: true }).click();
              assert.equal(await days.first().getAttribute("aria-pressed"), "true");
              await main.getByRole("region", { name: "Study tasks" }).getByRole("heading", { name: "Today's study tasks" }).waitFor();
              await main.getByRole("button", { name: "Build study plan", exact: true }).press("Enter");
              assert.ok(await main.getByRole("region", { name: "Adaptive study planner" })
                .evaluate(node => document.activeElement?.contains(node) && document.activeElement !== document.body));
              await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
            }
            if (studentCommunication && extraSize.width === 320) {
              const controls = main.locator(".student-private-messages-thread button, .student-alert-actions button");
              const fit = await controls.evaluateAll(items => items.length > 0 && items.every(item => {
                const box = item.getBoundingClientRect();
                return box.width > 0 && box.left >= 0 && box.right <= window.innerWidth;
              }));
              assert.ok(fit, "Message and notification actions must fit the phone viewport");
              await capture(page, `student-${label}-320-${theme}`);
            }
            if (label === "Study Planner" || label === "Center Classrooms" ||
                label === "AI Study Agent" || label === "User Management")
              await capture(page, `${role}-${label.replaceAll(" ", "-")}-${extraSize.width}-${theme}`);
            await page.setViewportSize(sizes[device]);
            if (label === "My Classrooms" && (role === "student" || role === "instructor")) {
              await main.locator(role === "student" ? ".hybrid-classroom-directory[aria-busy=false]" : ".directory-panel[aria-busy=false]").waitFor();
              await capture(page, `${role}-classrooms-${device}-${theme}`);
            }
            if (label === "Overview") {
              if (role === "admin") await main.locator(".dash-stats").waitFor();
              await capture(page, `${role}-overview-${device}-${theme}`);
            }
            if (
              device === "mobile" &&
              (integrationScreen ||
                (role === "student" &&
                  ["Mistake-to-Mastery", "AI Study Agent", "Score Progress"].includes(label)))
            ) {
              await page.setViewportSize({ ...sizes.mobile, width: 320 });
              if (label === "Score Progress") {
                const results = main.getByRole("region", {name: "Practice and exam results", exact: true});
                await results.getByRole("table").waitFor();
                await results.focus();
                assert.equal(await results.evaluate(el => document.activeElement === el), true);
                await results.press("ArrowRight");
                await page.waitForFunction(() => document.activeElement?.scrollLeft > 0);
                await capture(page, `student-score-progress-narrow-${theme}`);
              }
              if (label === "AI Study Agent") {
                await main
                  .getByRole("button", { name: "Recheck saved practice" })
                  .waitFor();
                await main
                  .getByRole("button", { name: "Set up five fresh questions" })
                  .first()
                  .waitFor();
              }
              await checkWidth(page, `${role} ${label} at 320px ${theme}`);
              await page.setViewportSize(sizes.mobile);
            }
          }
          await openDrawer(page);
          await sidebar
            .getByRole("button", { name: "Help & guides", exact: true })
            .click();
          await main
            .getByRole("heading", { name: "What do you need help with?" })
            .waitFor();
          await checkWidth(page, `${role} Help ${device} ${theme}`);
          if (theme === "dark")
            await capture(page, `${role}-help-${device}-dark`);
        }
      }

      await page.setViewportSize(sizes.tablet);
      await checkWidth(page, `${role} Help tablet`);
      if (role === "student") await capture(page, "student-help-tablet-dark");
      for (const width of [320, 410, 411, 540, 541]) {
        await page.setViewportSize({ width, height: 720 });
        await checkWidth(page, role + " Help at " + width);
        assert.ok(await topbar.evaluate(bar => {
          const buttons = [...bar.querySelectorAll("button")].filter(button => button.checkVisibility());
          return buttons.length > 0 && buttons.every(button => {
            const box = button.getBoundingClientRect();
            return box.width > 0 && box.left >= 0 && box.right <= innerWidth;
          });
        }), role + " Help controls at " + width);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      const helpButton = topbar.getByRole("button", {
        name: "Help & guides",
        exact: true,
      });
      await helpButton.click();
      await testHelp(page);
      // Start using the search field before the navigation frame runs.
      assert.ok(await helpButton.evaluate(async (button) => {
        button.focus();
        button.click();
        const input = document.querySelector('.help-center input[type="search"]');
        input.focus();
        await new Promise(resolve => requestAnimationFrame(resolve));
        return document.activeElement === input;
      }), "Navigating to Help stole focus from guide search");
      const guideLinks = main.locator(".help-center details button");
      const links = await guideLinks.allTextContents();
      const expectedLinks = { student: 28, instructor: 8, parent: 12, center: 7, admin: 9 };
      assert.equal(links.length, expectedLinks[role], role + " contextual guide actions");
      for (const link of links)
        assert.ok(entries.some(label => link.trim() === "Go to " + label.trim()), role + " " + link);
      const [query, target] = {
        student: ["private message", "Messages"],
        instructor: ["class needs", "Class Analytics"],
        parent: ["assignment overview", "Assignment Overview"],
        center: ["teaching schedule", "Calendar"],
        admin: ["directory", "Learning Centers"],
      }[role];
      const guideSearch = main.getByRole("searchbox", { name: "Search guides" });
      const [lookup, destination] = {
        student: ["completing a reminder", "Study Planner"],
        instructor: ["overdue work", "Class Analytics"],
        parent: ["without deadlines", "Assignment Overview"],
        center: ["correct attendance", "Center Classrooms"],
        admin: ["find account email", "User Management"],
      }[role];
      await guideSearch.fill(lookup);
      await guideSearch.press("Enter");
      await page.keyboard.press("Space");
      await page.keyboard.press("Tab");
      const action = main.locator(".help-center details[open]").getByRole("button", {
        name: "Go to " + destination, exact: true,
      });
      assert.ok(await action.evaluate(node => node === document.activeElement));
      await checkWidth(page, role + " contextual Help action");
      await page.keyboard.press("Enter");
      await heading(destination).waitFor();
      await helpButton.click();
      const reviews = main.getByRole("button", { name: "Answer disputes", exact: true });
      if (["student", "instructor", "admin"].includes(role)) {
        await reviews.press("Enter");
        const board = main.locator(".academic-board");
        assert.ok(await board.evaluate(node => node.open && node.querySelector("summary") === document.activeElement));
        await board.getByRole("button", { name: "Refresh reviews" }).waitFor();
        await checkWidth(page, role + " answer reviews");
        await board.locator(":scope > summary").press("Space");
      } else {
        assert.equal(await reviews.count(), 0);
        assert.equal(await main.locator(".academic-board").count(), 0);
      }
      const [academicQuery, academicTitle] = {
        student: ["weekly practice recap", "Analytics"],
        instructor: ["reteaching outcomes", "Class Analytics"],
        parent: ["monthly report inbox", "Child Progress"],
        center: ["compare academic periods", "Reports"],
        admin: ["learning outcomes", "Platform Analytics"],
      }[role];
      await guideSearch.fill(academicQuery);
      await guideSearch.press("Enter");
      await page.keyboard.press("Space");
      const academicAction = main.getByRole("button", { name: "Go to " + academicTitle, exact: true });
      await academicAction.waitFor();
      await checkWidth(page, role + " academic guide");
      await capture(page, role + "-academic-guide");
      await academicAction.press("Enter");
      await heading(academicTitle).waitFor();
      await helpButton.click();
      const filter = main.getByRole("checkbox", { name: "Only guides with links to my pages" });
      await filter.press("Space");
      assert.equal(await main.locator(".help-center summary").count(), links.length);
      assert.equal(await main.locator(".help-center__actions").count(), 0);
      const [task, pageTitle] = {
        student: ["office hours", "My Teachers"],
        instructor: ["guardian meeting", "Sessions & Calendar"],
        parent: ["book family meeting", "Study Calendar"],
        center: ["reserve room", "Calendar"],
        admin: ["actor reference", "Permission Activity"],
      }[role];
      await guideSearch.fill(task);
      await guideSearch.press("Enter");
      await page.keyboard.press("Space");
      const taskButton = main.getByRole("button", { name: "Go to " + pageTitle, exact: true });
      await taskButton.waitFor();
      await checkWidth(page, role + " filtered guide");
      await capture(page, role + "-task-guide");
      await taskButton.press("Enter");
      await heading(pageTitle).waitFor();
      await helpButton.click();
      await filter.check();
      await guideSearch.fill("email change code");
      assert.equal(await main.locator(".help-center summary").count(), 1);
      await guideSearch.fill("unmatched-guide-123");
      await main.getByText(/No guides match your search/).waitFor();
      assert.equal(await main.getByText("Turn off the page filter").count(), 0);
      await guideSearch.fill("academic correction");
      const reveal = main.getByRole("button", { name: "Turn off the page filter" });
      await reveal.press("Enter");
      assert.equal(await filter.isChecked(), false);
      assert.ok(await guideSearch.evaluate(node => node === document.activeElement));
      assert.equal(await guideSearch.inputValue(), "academic correction");
      await main.locator(".help-center summary", { hasText: "report a problem" }).waitFor();
      await guideSearch.fill("unmatched-guide-123");
      const support = main.getByRole("button", { name: "Support requests", exact: true });
      const loaded = page.waitForResponse(response => response.url().endsWith("/api/cases"));
      await support.press("Enter");
      assert.equal((await loaded).status(), 200);
      const desk = main.locator("details.support-desk");
      assert.ok(await desk.evaluate(node => node.open && node.querySelector("summary") === document.activeElement));
      await desk.getByRole("button", { name: "Submit report" }).waitFor();
      await checkWidth(page, role + " support requests");
      await capture(page, role + "-support-requests");
      await desk.locator(":scope > summary").press("Space");
      await guideSearch.fill(query);
      const guideAction = main.getByRole("button", { name: "Go to " + target, exact: true });
      await guideSearch.press("Enter");
      await page.keyboard.press("Space");
      await guideAction.waitFor();
      await checkWidth(page, role + " expanded guide");
      await capture(page, role + "-help-action");
      await guideAction.press("Enter");
      await heading(target).waitFor();
      await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");
      await helpButton.click();
      await main.getByRole("navigation", {name: "Help topics"}).waitFor();
      for (const [action, destination] of helpDestinations[role]) {
        await helpButton.click();
        await main.getByRole("button", { name: action, exact: true }).click();
        await heading(destination).waitFor();
        await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");
      }
      await page.keyboard.press("Control+k");
      const search = page.getByRole("searchbox", {
        name: "Search SAT Studio pages",
      });
      await search.fill("missing page zzz");
      assert.ok(await page.evaluate(() =>
        document.elementFromPoint(50, 100)?.closest(".command-overlay") != null
      ), role + " page search must cover the sidebar");
      const noPages = page.locator(".command-empty");
      await noPages.getByText("No matching pages").waitFor();
      await noPages.getByRole("button", { name: "Show all pages" }).press("Enter");
      assert.equal(await search.inputValue(), "");
      assert.ok(await search.evaluate(node => node === document.activeElement));
      assert.equal(await page.locator(".command-result").count(), entries.length + 1);
      await search.fill("missing page zzz");
      await noPages.getByRole("button", { name: "Help & guides" }).press("Enter");
      await heading("Help & guides").waitFor();
      await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");
      await page.keyboard.press("Control+k");
      await search.fill("missing page zzz");
      await search.press("Escape");
      const trigger = topbar.getByRole("button", { name: /Find a page/ });
      await page.waitForFunction(() => document.activeElement?.classList.contains("command-trigger"));
      await trigger.press("Enter");
      const selectedPage = page.locator(".command-result.selected");
      await selectedPage.getByText("Overview", { exact: true }).waitFor();
      assert.equal(await search.inputValue(), "");
      await search.press("ArrowDown");
      await selectedPage.getByText(entries[1].trim(), {exact:true}).waitFor();
      const firstResult = page.locator(".command-result").first();
      await firstResult.hover();
      assert.notEqual(await firstResult.evaluate(node => getComputedStyle(node).borderColor),
        await selectedPage.evaluate(node => getComputedStyle(node).borderColor),
        "Hover must leave the keyboard selection distinct");
      await search.press("ArrowUp");
      await selectedPage.getByText("Overview", {exact:true}).waitFor();
      if (role === "student") await capture(page, "student-page-search-dark");
      await search.fill(academicQuery);
      await selectedPage.getByText(academicTitle, { exact: true }).waitFor();
      await search.fill("help & guides");
      await search.press("Enter");
      await main
        .getByRole("heading", { name: "What do you need help with?" })
        .waitFor();
      assert.equal(await search.count(), 0);
      await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");
      await topbar.getByRole("button", { name: /Open settings for/ }).click();
      await topbar
        .getByRole("heading", { level: 1, name: /Settings/ })
        .waitFor();

      if (role === "student") {
        await page.keyboard.press("Control+k");
        await search.fill("question");
        await selectedPage.getByText("Question Bank", { exact: true }).waitFor();
        await search.fill("question bank");
        await search.press("Enter");
        await main.getByRole("heading", { name: "Question Bank", exact: true, level: 2 }).waitFor();
        assert.equal(await main.locator(".bank-library__subject").count(), 2);
        assert.equal(await main.locator(".bank-library__stat").count(), 3);
        await main.getByRole("button", { name: /^Math / }).click();
        assert.equal(await main.locator(".bank-library__domain").count(), 4);
        assert.equal(await main.locator("[data-question-id]").count(), 0);
        await main.getByRole("button", { name: /^Problem Solving & Data Analysis / }).click();
        await main.getByRole("heading",{name:"82 questions",exact:true}).waitFor();
        const drill=main.locator(".bank-drill");
        assert.equal(await main.locator("[data-question-id]").count(),1,"Only one question should render even when multiple results match.");
        for(let number=1;number<28;number++){
          await drill.locator(".bank-drill__position").getByText(new RegExp("Question "+number+" ")).waitFor();
          await drill.getByRole("button",{name:"Skip question",exact:true}).click();
        }
        await drill.locator(".bank-drill__position").getByText(/Question 28/).waitFor();
        const pageTwo=await drill.getAttribute("data-question-id");
        await page.reload({waitUntil:"domcontentloaded"});
        await main.locator('[data-question-id="'+pageTwo+'"]').waitFor();
        await drill.locator(".bank-drill__position").getByText(/Question 28/).waitFor();
        await main.getByLabel("Skill",{exact:true}).selectOption("probability");
        await main.getByRole("heading",{name:"14 questions",exact:true}).waitFor();
        await main.locator('[data-question-id="studio-math-038"]').waitFor();
        await drill.locator(".bank-question__option").nth(0).click();
        await drill.getByRole("button",{name:"Check answer",exact:true}).click();
        await drill.locator(".bank-drill__feedback[data-outcome='correct']").waitFor();
        assert.match(await drill.getByRole("status",{name:"Correct answer streak"}).innerText(),/1\s*streak/);
        const drillMode = dynamicWorkspaceEnabled ? "dynamic" : "ai";
        await switchStudentWorkspace(page, drillMode);
        await main.locator('[data-question-id="studio-math-038"]').waitFor();
        assert.equal(await main.getByLabel("Skill", { exact: true }).inputValue(), "probability");
        assert.match(await drill.getByRole("status", { name: "Correct answer streak" }).innerText(), /1\s*streak/);
        assert.equal(await drill.locator('[data-correct="true"]').count(), 1);
        await checkWidth(page, drillMode + " question drill at 390px");
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await capture(page, `workspaces-question-drill-${drillMode}-mobile`);
        const portrait = page.viewportSize();
        await page.setViewportSize({ width: 640, height: 320 });
        await page.locator("#workspace-mobile-toggle").press("Enter");
        const drillLast = nav.locator(dynamicWorkspaceEnabled ? ".dynamic-nav-link:visible" : ".nav-btn:visible").last();
        await checkLastEntry(page, drillLast);
        await capture(page, `student-${drillMode}-landscape`);
        await dismissDrawer(page, drillLast);
        await page.setViewportSize(portrait);
        await switchStudentWorkspace(page, "ai");
        await main.locator('[data-question-id="studio-math-038"]').waitFor();
        await drill.getByRole("button",{name:"Next question",exact:true}).click();
        await main.locator('[data-question-id="studio-math-055"]').waitFor();
        await drill.locator(".bank-question__option").nth(1).click();
        await drill.getByRole("button",{name:"Check answer",exact:true}).click();
        await drill.locator(".bank-drill__feedback[data-outcome='correct']").waitFor();
        assert.match(await drill.getByRole("status",{name:"Correct answer streak"}).innerText(),/2\s*streak/);
        await drill.getByRole("button",{name:"Next question",exact:true}).click();
        await main.locator('[data-question-id="studio-math-056"]').waitFor();
        await drill.locator(".bank-question__option").nth(0).click();
        await drill.getByRole("button",{name:"Check answer",exact:true}).click();
        await drill.locator(".bank-drill__feedback[data-outcome='incorrect']").waitFor();
        assert.match(await drill.getByRole("status",{name:"Correct answer streak"}).innerText(),/0\s*streak/);
        await drill.getByRole("button",{name:"Previous",exact:true}).click();
        await main.locator('[data-question-id="studio-math-055"]').waitFor();
        assert.equal(await drill.getByRole("button",{name:"Check answer",exact:true}).count(),0);
        assert.match(await drill.getByRole("status",{name:"Correct answer streak"}).innerText(),/0\s*streak/);
        await main.getByLabel("Difficulty").selectOption("hard");
        await main.getByLabel("Skill", { exact: true }).selectOption("probability");
        const bankSearch = main.getByRole("searchbox", { name: "Search question bank" });
        await bankSearch.fill("no-matching-question-in-this-topic");
        await main.getByRole("heading", { name: "No questions found" }).waitFor();
        assert.equal(await main.locator("[data-question-id]").count(), 0);
        await main.getByText(/Try fewer words/).waitFor();
        await main.locator(".bank-library__filter-disclosure summary").click();
        await main.getByText(/5 questions match these filters/).waitFor();
        await main.getByRole("button", { name: "Clear search and keep filters" }).press("Enter");
        assert.equal(await bankSearch.inputValue(), "");
        assert.ok(await bankSearch.evaluate(node => node === document.activeElement));
        assert.equal(await main.getByLabel("Difficulty").inputValue(), "hard");
        assert.equal(await main.getByLabel("Skill", { exact: true }).inputValue(), "probability");
        await main.locator("[data-question-id]").first().waitFor();
        await bankSearch.fill("exactly one is square");
        await main.getByText(/What is the probability exactly one is square/).waitFor();
        await main.getByRole("heading",{name:"1 question",exact:true}).waitFor();
        // Use this student's signed-in browser session for the corresponding API checks.
        const questionsFor = async params => {
          const response = await page.request.get("/api/questions", {
            params: { section: "math", skill: "probability", count: 8, ...params },
          });
          assert.equal(response.status(), 200);
          return response.json();
        };
        const filtered = await questionsFor({ view: "bank", q: "exactly one is square" });
        assert.equal(filtered.total, 1);
        assert.equal(filtered.practiceTotal, 14, "Free-text search must not limit practice");
        const hardBank = await questionsFor({ view: "bank", difficulty: "hard" });
        assert.equal(hardBank.practiceTotal, 5);
        assert.equal(hardBank.skillTotals.probability, hardBank.practiceTotal);
        assert.equal(hardBank.total, hardBank.practiceTotal);
        const practice = await questionsFor({ difficulty: "hard" });
        const byId = (a, b) => a.id.localeCompare(b.id);
        assert.deepEqual([...practice.questions].sort(byId), [...hardBank.questions].sort(byId));
        const selected=await drill.getAttribute("data-question-id");
        const setSession=async cookie=>{
          const [name,value]=cookie.split(";")[0].split("=");
          await page.context().addCookies([{name,value,url:base,httpOnly:true,sameSite:"Lax"}]);
          await page.goto("/?view=question-bank",{waitUntil:"domcontentloaded"});
        };
        for(const variant of availableWorkspaceModes.toReversed()){
          await switchStudentWorkspace(page,variant);
          await page.reload({waitUntil:"domcontentloaded"});
          await main.locator('[data-question-id="'+selected+'"]').waitFor();
          assert.equal(await main.getByLabel("Difficulty").inputValue(),"hard");
          assert.equal(await main.getByLabel("Skill",{exact:true}).inputValue(),"probability");
          assert.equal(await bankSearch.inputValue(),"exactly one is square");
        }
        // Switching accounts clears private browser state, including search history.
        const bankKey = await page.evaluate(()=>"sat-bank-v1:"+sessionStorage.getItem("sat-practice-tab-v1"));
        assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).id,bankKey),selected);
        await setSession(siblingCookie);
        await main.locator(".bank-library__subject").first().waitFor();
        assert.equal(await main.locator("[data-question-id]").count(),0);
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),bankKey),null);
        await setSession(cookie);
        await main.locator(".bank-library__subject").first().waitFor();
        assert.equal(await main.locator("[data-question-id]").count(),0);
        await main.getByRole("button",{name:/^Math /}).click();
        await main.getByRole("button",{name:/^Problem Solving & Data Analysis /}).click();
        await main.getByLabel("Difficulty").selectOption("hard");
        await main.getByLabel("Skill",{exact:true}).selectOption("probability");
        await bankSearch.fill("exactly one is square");
        await main.locator('[data-question-id="'+selected+'"]').waitFor();
        const questionCard=main.locator("[data-question-id]");
        assert.equal(await questionCard.count(),1);
        assert.ok(await questionCard.evaluate(element=>element.classList.contains("bank-question--paper")));
        await questionCard.getByRole("heading",{level:3,name:/What is the probability exactly one is square/}).waitFor();
        const options=questionCard.getByRole("list",{name:"Answer choices"});
        assert.equal(await options.getByRole("listitem").count(),4);
        assert.equal(await questionCard.locator('[data-correct="true"]').count(),0);
        const questionTimer=questionCard.getByRole("timer",{name:"Question timer"});
        await questionTimer.getByText(/^00:0[1-9]$|^00:[1-5][0-9]$|^0[1-9]:[0-5][0-9]$/).waitFor();
        await questionCard.locator(".bank-question__option").nth(1).click();
        await questionCard.getByRole("button",{name:"Check answer",exact:true}).press("Enter");
        const solution=questionCard.getByRole("region",{name:"Solution and explanation"});
        const rationale=solution.locator(":scope > p").filter({hasText:/Either tile can be square/});
        await rationale.waitFor();
        assert.equal(await questionCard.locator('[data-correct="true"]').count(),1);
        const correctLetter = await options.locator('[data-correct="true"] .bank-question__letter').innerText();
        assert.match(correctLetter, /^[A-D]$/);
        await solution.getByText("Answer " + correctLetter, { exact: true }).waitFor();
        await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "Solution & Explanation");
        await questionCard.getByRole("button",{name:"Hide explanation",exact:true}).click();
        assert.equal(await questionCard.locator('[data-correct="true"]').count(),1,"Checked answer feedback stays visible.");
        assert.equal(await solution.count(),0);
        const frozenTime=await questionTimer.innerText();
        await page.waitForTimeout(1100);
        assert.equal(await questionTimer.innerText(),frozenTime,"Question timer stops after checking.");
        await questionCard.getByRole("button",{name:"Show explanation",exact:true}).click();
        await rationale.waitFor();
        await solution.getByText("Compare answer choices", { exact: true }).click();
        const comparison=solution.getByRole("group",{name:"Compare answer choices"});
        await comparison.getByText(/^Why B fits instead of A · Either tile can be square/).waitFor();
        await comparison.getByLabel("Alternative").selectOption("2");
        await comparison.getByText(/^Why B fits instead of C · Either tile can be square/).waitFor();
        await questionCard.getByRole("button",{name:"Save question",exact:true}).waitFor();
        assert.equal(await questionCard.getByRole("button",{name:"Save question",exact:true}).isEnabled(),true);
        await questionCard.getByRole("button", { name: "Finish", exact: true }).press("Enter");
        await main.locator(".bank-drill-finished h3:focus").filter({ hasText: "Set complete" }).waitFor();
        await main.getByRole("button", { name: "Review questions" }).press("Enter");
        await questionCard.locator(".bank-question__prompt:focus").waitFor();
        assert.equal(await questionCard.locator('[data-correct="true"]').count(), 1);
        assert.equal(await questionTimer.innerText(), frozenTime);
        await main
          .getByRole("button", { name: "Set up practice", exact: true })
          .click();
        assert.ok(
          await main
            .getByRole("button", { name: "Math", exact: true })
            .evaluate((button) => button.classList.contains("selected")),
        );
        assert.ok(
          await main
            .getByRole("button", { name: "Hard", exact: true })
            .evaluate((button) => button.classList.contains("selected")),
        );
        assert.equal(await main.getByLabel("Skill", { exact: true }).inputValue(), "probability");
        assert.equal(await main.getByLabel("Topic", { exact: true }).inputValue(), "Problem Solving & Data Analysis");
        const summary=main.getByRole("region",{name:"Your session",exact:true});
        await summary.getByText("Probability and conditional probability",{exact:true}).waitFor();
        await summary.getByText("Hard",{exact:true}).waitFor();
        await summary.getByText(/5 questions match these filters/).waitFor();
        await capture(page, "student-bank-practice-mobile");
        await main.getByRole("button", { name: "All levels", exact: true }).click();
        assert.equal(await summary.getByText(/5 questions match these filters/).count(), 0);
        await summary.getByText("Question limit", { exact: true }).waitFor();
        await main.getByRole("button", { name: "Hard", exact: true }).click();
      }
      const openFromSearch = async (label) => {
        await page.keyboard.press("Control+k");
        await search.fill(label);
        await search.press("Enter");
      };
      if (role === "student") {
        // The saved search finds one hard card. Draw its skill at the selected difficulty.
        await openFromSearch("Question Bank");
        await main.locator('[data-question-id="studio-math-056"]').waitFor();
        await main.getByLabel("Difficulty").selectOption("all");
        await main.getByLabel("Skill", { exact: true }).selectOption("all");
        await main.getByRole("heading", { name: "1 question", exact: true }).waitFor();
        await main.getByRole("button", { name: "Practice skill", exact: true }).click();
        const skillSummary = main.getByRole("region", { name: "Your session", exact: true });
        await skillSummary.getByText("All levels", { exact: true }).waitFor();
        await skillSummary.getByText("Probability and conditional probability", { exact: true }).waitFor();
        const five = main.getByRole("button", { name: "5 questions", exact: true });
        assert.equal(await five.getAttribute("aria-pressed"), "true");
        await main.getByRole("button", { name: "20 questions", exact: true }).click();
        await skillSummary.getByText(/14 questions match these filters/).waitFor();
        await five.click();

        // A delayed question request from a departed view must not start a drill.
        const questionRequest = "**/api/questions?**";
        let releaseQuestions;
        const release = new Promise(resolve => { releaseQuestions = resolve; });
        await page.route(questionRequest, async (route) => {
          await release;
          await route.continue();
        }, { times: 1 });
        try {
          const started = page.waitForRequest(request =>
            new URL(request.url()).pathname === "/api/questions",
          );
          await main.getByRole("button", { name: "Start practice session" }).click();
          await started;
          await openFromSearch("Overview");
          await heading("Overview").waitFor();
          await page.goBack();
          await heading("Practice").waitFor();
          const received = page.waitForResponse(response =>
            new URL(response.url()).pathname === "/api/questions",
          );
          releaseQuestions();
          assert.equal((await received).status(), 200);
          await main.getByRole("button", { name: "Start practice session" }).waitFor();
        } finally {
          releaseQuestions();
          await page.unroute(questionRequest);
        }
        await openFromSearch("Overview");
        await main.getByRole("button", { name: /^(Suggested session|\d+ of \d+ done)$/ })
          .and(main.getByTitle("View suggested session", { exact: true })).click();
        await main.getByRole("heading", { name: /^Your (?:starter|personalized) 60-minute plan$/ }).waitFor();
        await main.getByRole("button", { name: "Add to checklist" }).first().waitFor();
        await openFromSearch("Score Progress");
        await main.getByRole("button", { name: "Log a score", exact: true }).click();
        await main.getByLabel("Reading & Writing (200–800)", { exact: true }).waitFor();
      }
      if (role === "student") {
        // Deliberately use the same long name for two distinct instructors.
        const roomPath = "**/api/classrooms";
        const teacherName = "A".repeat(60);
        const classrooms = [
          ["Algebra", "one", "approved"], ["Reading", "one", "pending"], ["Geometry", "two", "pending"],
        ].map(([name, instructorGroup, status]) => ({
          id: name, name, instructorGroup, status, role: "student", teacherName,
          code: null, students: 0, assignments: 0, completed: 0, description: "",
        }));
        await page.route(roomPath, route => route.fulfill({ json: { classrooms } }));
        try {
          await page.setViewportSize({ width: 320, height: 740 });
          await openFromSearch("My Teachers");
          const cards = main.locator(".teacher-directory-entry");
          await cards.nth(1).waitFor();
          assert.equal(await cards.count(), 2);
          assert.match(await cards.first().innerText(), /Algebra[\s\S]+Reading/);
          assert.equal(await cards.getByText("Pending classroom approval").count(), 2);
          assert.equal(await cards.getByRole("button", { name: "Enter classroom" }).count(), 1);
          await checkWidth(page, "Teachers with long identical names");
          await capture(page, "student-teachers-narrow");
          const find = main.getByRole("searchbox", {name: "Search teachers or classes"});
          await find.fill("Geometry");
          assert.equal(await cards.count(), 1);
          assert.equal(await cards.getByRole("button").count(), 0);
          await find.fill("absent");
          await main.getByRole("button", {name:"Clear search"}).click();
          assert.equal(await cards.count(), 2);
          const request = main.getByRole("button", { name: "Request enrollment" });
          await main.getByLabel("Classroom join code").fill("ZZZZZ-12345");
          assert.equal(await request.isDisabled(), true);
          await main.getByLabel("Classroom join code").fill("abcde-12345");
          assert.equal(await request.isEnabled(), true);
        } finally {
          await page.unroute(roomPath);
          await page.setViewportSize({ width: 390, height: 844 });
        }
        await openFromSearch("Lessons");
        const lab=main.locator("details").filter({has:page.locator("summary").filter({hasText:"Geometry Lab"})}).last();
        const labSummary=lab.locator("summary").first();
        await labSummary.click();
        await lab.getByRole("button",{name:"Square",exact:true}).click();
        await lab.getByRole("button",{name:"Diagonal",exact:true}).click();
        await lab.getByRole("button",{name:"Show all steps",exact:true}).click();
        assert.equal(await lab.locator("ol li").count(),3);
        await checkWidth(page,"Geometry Lab");
        await lab.getByRole("button",{name:"Reset figure",exact:true}).click();
        await labSummary.click();
        const library=main.locator(".lesson-library");
        await library.getByRole("heading",{name:"Browse SAT lessons",exact:true}).waitFor();
        await library.getByRole("progressbar",{name:"Lessons completed",exact:true}).waitFor();
        await library.getByRole("button",{name:"Math",exact:true}).click();
        assert.equal(await library.getByRole("button",{name:"Math",exact:true}).getAttribute("aria-pressed"),"true");
        assert.equal(await library.locator('.lesson-library__section[data-subject="rw"]').count(),0);
        await library.getByLabel("Domain",{exact:true}).selectOption("Problem Solving & Data Analysis");
        await library.getByLabel("Status",{exact:true}).selectOption("unfinished");
        await library.getByRole("button",{name:"Reset filters",exact:true}).click();
        assert.equal(await library.getByLabel("Status",{exact:true}).inputValue(),"all");
        await main.getByRole("searchbox", { name: "Search lessons" }).fill("Conditional probability");
        await main.getByRole("button", { name: "Conditional probability", exact: true }).click();
        await main.getByRole("heading", { name: "Conditional probability", exact: true }).waitFor();
        const reader=main.locator(".lesson-reader");
        await reader.getByRole("heading",{name:"Worked example",exact:true}).waitFor();
        const checks=reader.getByRole("region",{name:"Learning checks",exact:true});
        assert.equal(await checks.locator("fieldset").count(),1,"Learning checks show one question at a time.");
        await checks.locator(".concept-option").first().click();
        await checks.getByRole("button",{name:"Next question",exact:true}).click();
        await checks.getByText("Question 2 of 2",{exact:true}).waitFor();
        await checks.locator(".concept-option").first().click();
        await checks.getByRole("button",{name:"Previous",exact:true}).click();
        assert.equal(await checks.locator(".concept-option").first().getAttribute("aria-pressed"),"true");
        await checks.getByRole("button",{name:"Next question",exact:true}).click();
        await checks.getByRole("button",{name:"Check answers",exact:true}).click();
        await checks.locator(".lesson-check__result").waitFor();
        await checks.getByRole("button",{name:"Try again",exact:true}).click();
        assert.equal(await checks.locator(".concept-option.selected").count(),0);
        await main.getByRole("button", { name: "Practice this skill" }).click();
        assert.equal(await main.getByLabel("Skill", { exact: true }).inputValue(), "probability");
        await openFromSearch("Vocabulary");
        const vocabulary=main.locator(".student-vocabulary");
        await vocabulary.getByRole("heading",{name:"Vocabulary flashcards",exact:true}).waitFor();
        const term = "Vocab browser fixture";
        const readVocabulary = async () => {
          const response = await page.request.get("/api/workspace");
          assert.equal(response.status(), 200);
          return (await response.json()).data.vocabulary;
        };
        assert.equal(await readVocabulary(), undefined, "The existing workspace has never saved a vocabulary collection.");
        const saveVocabularyChange = async (change, matches) => {
          const [response] = await Promise.all([
            page.waitForResponse(response => {
              const outgoing = response.request();
              return new URL(response.url()).pathname === "/api/workspace" && outgoing.method() === "PUT" &&
                matches(outgoing.postDataJSON().data.vocabulary);
            }),
            change(),
          ]);
          assert.equal(response.status(), 200, "Vocabulary edits must be accepted by cloud storage.");
          const persisted = await readVocabulary();
          assert.ok(matches(persisted), "A separate workspace read must return the committed vocabulary edit.");
          return persisted;
        };
        const fixtureCard = (cards) => cards?.find(card => card.term === term);
        await vocabulary.getByRole("button",{name:"Make a card",exact:true}).click();
        const vocabForm=vocabulary.getByRole("dialog",{name:"Create a word card",exact:true});
        await vocabForm.getByLabel("Word or phrase",{exact:true}).fill(term);
        await vocabForm.getByLabel("Definition (write it in your own words)",{exact:true}).fill("A vocabulary browser test definition.");
        await vocabForm.getByLabel("Example sentence (optional)",{exact:true}).fill("This is a test sentence.");
        const added = await saveVocabularyChange(
          () => vocabForm.getByRole("button",{name:"Save vocabulary card",exact:true}).click(),
          cards => fixtureCard(cards)?.reviews === 0,
        );
        assert.equal(added.length, 1);
        assert.equal(added[0].definition, "A vocabulary browser test definition.");
        await vocabForm.waitFor({state:"hidden"});
        const vocabSearch=vocabulary.getByRole("searchbox",{name:"Search your vocabulary"});
        await vocabSearch.fill(term);
        const review=vocabulary.getByRole("region",{name:"Flashcard review",exact:true});
        await review.locator('.student-vocab__flashcard[data-side="word"]').getByText(term,{exact:true}).waitFor();
        assert.equal(await review.getByRole("button",{name:"Again",exact:true}).count(),0);
        await review.locator(".student-vocab__flashcard").click();
        await review.getByText("A vocabulary browser test definition.",{exact:true}).waitFor();
        const reviewSaved = (reviews, successful) => (cards) => {
          const card = fixtureCard(cards);
          return card?.id === added[0].id && card.reviews === reviews && card.successfulReviews === successful;
        };
        await saveVocabularyChange(
          () => review.getByRole("button",{name:"Again",exact:true}).click(),
          reviewSaved(1, 0),
        );
        const round=vocabulary.getByRole("region",{name:"Review round summary",exact:true});
        await round.getByRole("heading",{name:"Review round complete",exact:true}).waitFor();
        await round.getByRole("button",{name:"Review again",exact:true}).click();
        await review.locator(".student-vocab__flashcard").click();
        await saveVocabularyChange(
          () => review.getByRole("button",{name:"Good",exact:true}).click(),
          reviewSaved(2, 1),
        );
        await round.getByRole("heading",{name:"Review round complete",exact:true}).waitFor();
        await vocabulary.getByRole("group",{name:"Vocabulary view"}).getByRole("button",{name:"Word collection",exact:true}).click();
        await vocabulary.getByRole("group",{name:"Review filter"}).getByRole("button",{name:/^All cards/}).click();
        const vocabCollection=vocabulary.getByRole("region",{name:"Word collection",exact:true});
        const vocabRow=vocabCollection.locator(".student-vocab__collection-row").filter({hasText:term});
        await vocabRow.getByText(/2 reviews/).waitFor();
        await capture(page, "student-vocabulary-reviewed-card");
        await vocabRow.getByRole("button",{name:`Study ${term}`,exact:true}).click();
        await review.locator('.student-vocab__flashcard[data-side="word"]').getByText(term,{exact:true}).waitFor();
        page.once("dialog",dialog=>dialog.accept());
        await saveVocabularyChange(
          () => review.getByRole("button",{name:`Remove ${term}`,exact:true}).click(),
          cards => Array.isArray(cards) && cards.length === 0,
        );
        await vocabulary.getByRole("region",{name:"Vocabulary empty state",exact:true}).waitFor();
        await openFromSearch("SAT Resources");
        const guide=main.locator(".sat-guide");
        await guide.getByRole("heading",{name:"SAT Resources",exact:true}).waitFor();
        assert.equal(await guide.locator(".sat-guide__step").count(),5);
        assert.equal(await guide.locator(".sat-guide__module").count(),4);
        await guide.getByRole("region",{name:"Full SAT Studio simulation",exact:true}).getByText("10 min",{exact:true}).waitFor();
        await guide.getByRole("button",{name:"Official resources",exact:true}).click();
        assert.equal(await guide.locator(".sat-guide__resource").count(),4);
        for(const [name,href] of [
          ["Open Bluebook practice","https://satsuite.collegeboard.org/practice/practice-tests/bluebook"],
          ["Browse practice tests","https://satsuite.collegeboard.org/practice/practice-tests"],
          ["Open official question bank","https://satsuite.collegeboard.org/practice/student-question-bank"],
          ["Open Khan Academy","https://www.khanacademy.org/test-prep/digital-sat"],
        ]){
          const link=guide.getByRole("link",{name,exact:true});
          assert.equal(await link.getAttribute("href"),href);
          assert.equal(await link.getAttribute("target"),"_blank");
        }
        const { checkCalculators } = await import("./test-desmos-browser.mjs");
        await checkCalculators(page, guide, () =>
          guide.getByRole("button",{name:"Graphing Calculator",exact:true}).click());
        await guide.getByLabel("Graph equation").fill("x^2");
        await guide.getByRole("img",{name:"Graph of y = x^2", exact:true}).locator("polyline").first().waitFor();
        await guide.getByLabel("Graph equation").fill("x+");
        await guide.getByRole("alert").waitFor();
        await guide.getByRole("button",{name:"Study guide",exact:true}).click();
        await guide.getByRole("button",{name:"Lessons",exact:true}).click();
        await main.getByRole("heading",{name:"Browse SAT lessons",exact:true}).waitFor();
        await openFromSearch("SAT Resources");
        await guide.getByRole("button",{name:"Official resources",exact:true}).click();
        await guide.getByRole("button",{name:"Open practice",exact:true}).click();
        await main.getByRole("heading",{name:"Choose your next practice set",exact:true}).waitFor();
      }
      if (role === "instructor") {
        await openFromSearch("My Classrooms");
        const teachingRoom = main.locator(".directory-room").filter({hasText:"Integration SAT Classroom"});
        await teachingRoom.getByRole("button",{name:"Manage classroom"}).click();
        const roster = main.getByRole("searchbox",{name:"Search enrolled students"});
        await roster.fill("nobody-matches-this-name");
        await main.getByText("No matching students.").waitFor();
        await main.getByRole("button", { name: "Clear search", exact: true }).click();
        assert.equal(await roster.inputValue(), "");
        await main.getByRole("button",{name:/Remove .+ from classroom/}).first().waitFor();
        await checkWidth(page,"Instructor roster");
        await openFromSearch("Class Analytics");
        await main.getByLabel("Teaching classroom", {exact:true}).selectOption({label:"Integration SAT Classroom"});
        await main.getByRole("heading", {name:"Classroom results"}).waitFor();
        await main.getByRole("heading", {name:"Student support overview"}).waitFor();
        await checkWidth(page, "Instructor class results");
        const results = main.getByRole("table", {name: "Student results"});
        await results.getByRole("rowheader").first().waitFor();
        assert.ok(await results.locator("tbody td > span").first().isVisible());
        const followUps = main.locator("summary", {hasText:"Suggested follow-ups"});
        await followUps.press("Enter");
        await main.getByText(/Check the student’s work/).waitFor();
        await capture(page, "instructor-class-results");
        const supportSearch = main.getByRole("searchbox", { name: "Find a student in the overview" });
        await supportSearch.fill("no matching learner zzz");
        await main.getByText(/No students match these filters/).waitFor();
        assert.equal(await followUps.count(), 0);
        await main.getByRole("button", { name: "Reset overview" }).press("Enter");
        assert.ok(await supportSearch.evaluate(input => input === document.activeElement));
        await followUps.waitFor();
        await openFromSearch("Lesson Materials");
        await main.locator(".classroom-files").waitFor();
        const messageRequests = [];
        const recordMessageRequest = request => {
          if (new URL(request.url()).pathname.endsWith("/messages"))
            messageRequests.push(request);
        };
        page.on("request", recordMessageRequest);
        await openFromSearch("Messages");
        const session = await (await page.request.get("/api/auth/me")).json();
        const classroom = main.getByLabel("Teaching classroom", { exact: true });
        const privateMessages = main.getByRole("heading", { name: "Private student messages", exact: true });
        await classroom.selectOption({ label: "Integration SAT Classroom" });
        await privateMessages.waitFor();
        // A repeated change event for the selected classroom must retain its inbox.
        await classroom.selectOption({ label: "Integration SAT Classroom" });
        await privateMessages.waitFor();
        const inbox = main.getByRole("navigation", { name: "Student conversations" });
        const student = inbox.getByRole("button", { name: /^Test Student\b/ });
        await student.waitFor();
        const refresh = main.getByRole("button", { name: "Refresh inbox", exact: true });
        const inboxResponse = page.waitForResponse(response => {
          const url = new URL(response.url());
          return url.pathname.endsWith("/messages") &&
            response.request().method() === "GET" && !url.search;
        });
        await refresh.click();
        const receivedInbox = await inboxResponse;
        assert.equal(receivedInbox.status(), 200);
        assert.equal(receivedInbox.request().headers()["x-sat-account"], session.user.id);
        if ((await student.getAttribute("aria-pressed")) !== "true") await student.click();
        await main.getByText("Welcome to our private SAT classroom conversation.", { exact: true }).waitFor();
        const { conversations } = await receivedInbox.json();
        const studentId = conversations.find(item => item.studentName === "Test Student")?.studentId;
        assert.ok(studentId);
        const openedThread = messageRequests.find(request =>
          request.method() === "GET" && new URL(request.url()).searchParams.get("studentId") === studentId,
        );
        assert.ok(openedThread, "Expected the instructor to open the selected learner's thread");
        assert.equal(openedThread.headers()["x-sat-account"], session.user.id);
        assert.equal(openedThread.headers()["x-sat-request"], "1");
        page.off("request", recordMessageRequest);
        const reply = "Instructor browser reply for the isolated classroom";
        await main.getByRole("textbox", { name: "Write a private message" }).fill(reply);
        const sent = page.waitForResponse(response =>
          new URL(response.url()).pathname.endsWith("/messages") &&
          response.request().method() === "POST",
        );
        await main.getByRole("button", { name: "Send", exact: true }).click();
        const sentReply = await sent;
        assert.equal(sentReply.status(), 201);
        assert.equal(sentReply.request().headers()["x-sat-account"], session.user.id);
        await main.getByText(reply, { exact: true }).waitFor();
      }
      if (role === "student" || role === "instructor") {
        const student = role === "student";
        const pattern = "**/api/consent-links?kind=" + (student ? "parent" : "center");
        let unavailable = true;
        const contact = {
          id: "requester", name: "A".repeat(64), email: "a".repeat(59) + "@example.test",
          status: "pending", requestedAt: "2026-01-01T00:00:00Z",
        };
        await page.route(pattern, route => route.fulfill(unavailable
          ? { status: 503, json: { error: "Unable to check invitations" } }
          : { json: { view: "incoming", serverTime: Date.now(), links: [contact] } }));
        try {
          await openFromSearch(student ? "Parent Connections" : "Center Invitations");
          await main.getByRole("alert").filter({ hasText: "Unable to check invitations" }).waitFor();
          assert.equal(await main.getByText(/No parents have requested|No centers have invited/).count(), 0);
          unavailable = false;
          await main.getByRole("button", { name: "Refresh", exact: true }).click();
          const request = main.locator(".consent-link-card").filter({ hasText: contact.email });
          await request.waitFor();
          await page.setViewportSize({ width: 320, height: 740 });
          await checkWidth(page, role + " pending consent");
          await capture(page, role + "-incoming-320");
          const approve = request.getByRole("button", { name: "Approve", exact: true });
          const cancelApproval = async () => {
            const dialog = page.waitForEvent("dialog");
            const click = approve.click();
            const prompt = await dialog;
            const message = prompt.message();
            await prompt.dismiss();
            await click;
            assert.ok(message.includes(contact.email));
            return message;
          };
          if (student) {
            const share = request.getByRole("checkbox", { name: /Assignment titles/ });
            assert.equal(await share.isChecked(), false);
            const privateApproval = await cancelApproval();
            assert.match(privateApproval, /Shared categories: none/);
            assert.match(privateApproval, /Classroom assignments stay private/);
            await share.check();
            const assignmentsOnly = await cancelApproval();
            assert.match(assignmentsOnly, /Shared categories: assignments/);
            assert.match(assignmentsOnly, /exclude numeric results/);
            await request.getByRole("checkbox", { name: "Scores and accuracy" }).check();
            assert.match(await cancelApproval(), /include numeric results/);
          } else {
            assert.match(await cancelApproval(), /separate approval/);
          }
          await request.getByText("pending", { exact: true }).waitFor();
        } finally {
          await page.unroute(pattern);
        }
      }
      if (role === "center") {
        const pattern = "**/api/consent-links?kind=center";
        const teachers = [1, 2].map(id => ({
          id: "teacher-" + id, email: "teacher-" + id + "@example.test", name: "Teacher",
          status: "approved", classrooms: [],
        }));
        await page.route(pattern, route => route.fulfill({ json: { view: "outgoing", serverTime: Date.now(), links: teachers } }));
        try {
          await openFromSearch("Center Classrooms");
          const roomSearch = main.getByLabel("Search center classrooms");
          await roomSearch.fill("missing classroom");
          await main.getByText("No shared classrooms match this search.").waitFor();
          await main.getByRole("button", { name: "Clear search", exact: true }).click();
          assert.equal(await roomSearch.inputValue(), "");
          assert.ok(await roomSearch.evaluate(node => node === document.activeElement));
          await main.locator("summary", { hasText: "Propose a classroom" }).click();
          const teacher = main.getByLabel("Responsible instructor");
          const send = main.getByRole("button", { name: "Propose managed classroom" });
          assert.equal(await teacher.inputValue(), "");
          await teacher.selectOption("teacher-2");
          const name = main.getByLabel("New classroom name");
          await name.fill("Draft reading class");
          assert.ok(await send.isEnabled());
          teachers.pop();
          await main.getByRole("button", { name: "Refresh", exact: true }).click();
          await main.getByRole("alert").filter({ hasText: "no longer connected" }).waitFor();
          assert.equal(await teacher.inputValue(), "");
          assert.equal(await name.inputValue(), "Draft reading class");
          assert.ok(await send.isDisabled());
          await checkWidth(page, "center proposal after permission change");
          await capture(page, "center-proposal-reselect");
          await teacher.selectOption("teacher-1");
          assert.ok(await send.isEnabled());
          await openFromSearch("classroom report csv");
          await main.getByText(/No classroom reports are shared yet/).waitFor();
          assert.ok(await main.getByRole("button", { name: "Export CSV", exact: true }).isDisabled());
          assert.equal(await main.getByRole("region", { name: "Classroom activity table" }).count(), 0);
          await checkWidth(page, "center without classroom reports");
          await capture(page, "center-report-empty");
        } finally {
          await page.unroute(pattern);
        }
      }
      if (role === "parent") {
        // The selection should survive navigation, but revoked access must not.
        const {ids, revoke, change} = await connectFamily();
        const selector = main.getByLabel("Choose a connected learner");
        await openFromSearch("Overview");
        await selector.selectOption(ids[1]);
        assert.equal(await selector.inputValue(), ids[1]);
        assert.equal(await selector.locator("option:checked").innerText(), "Second learner");
        await main.getByRole("region",{name:"Weekly practice summary"}).getByText("Weekly practice for Second learner",{exact:true}).waitFor();
        await main.getByRole("button", { name: "View progress" }).click();
        await main.getByText("1400", { exact: true }).waitFor();
        assert.equal(await selector.inputValue(), ids[1]);
        assert.match(await selector.locator("option:checked").innerText(), /browser-learner-1@example\.test/);
        // Hold a real permissioned HTTP result until *after* the student
        // removes scores. Its late arrival must never repopulate the view.
        const parentLinks = "**/api/consent-links?kind=parent";
        let unblock, captured;
        const release = new Promise(resolve=>{unblock=resolve;});
        const read = new Promise(resolve=>{captured=resolve;});
        await page.route(parentLinks,async route=>{
          const response = await route.fetch();
          captured();
          await release;
          await route.fulfill({response});
        },{times:1});
        const score = main.getByText("1400",{exact:true});
        try {
          await main.getByRole("button", { name:"Refresh", exact:true }).click();
          await read;
          const started = Date.now();
          await change(1,"scores",false);
          await score.waitFor({state:"detached",timeout:1500});
          console.log("PASS: remote score withdrawal cleared an open view in " + (Date.now()-started) + " ms while an older report was held.");
        } finally {unblock();}
        await main.getByLabel("Choose a connected learner").waitFor();
        await selector.selectOption(ids[1]);
        await page.waitForTimeout(150);
        assert.equal(await score.count(),0);
        await page.context().setOffline(true);
        await selector.waitFor({state:"detached",timeout:2000});
        await change(1,"scores",true);
        await page.context().setOffline(false);
        await selector.selectOption(ids[1]);
        await score.waitFor();
        await openFromSearch("Study Calendar");
        await main.getByRole("heading", { name: /Second learner's planned study dates/ }).waitFor();
        await openFromSearch("Assignment Overview");
        await main.getByRole("heading", { name: "Assignment sharing is off" }).waitFor();
        assert.equal(await selector.inputValue(), ids[1]);
        await openFromSearch("Notifications");
        await main.getByText("Progress only", {exact:true}).nth(1).waitFor();
        await change(0,"assignments",true);
        await main.getByText("Progress and assignments", {exact:true}).waitFor();
        assert.equal(await main.getByText("Progress only", {exact:true}).count(), 1);
        await openFromSearch("My Children");
        const firstCard = main.locator(".consent-link-card").filter({hasText:"First learner"});
        const secondCard = main.locator(".consent-link-card").filter({hasText:"Second learner"});
        await secondCard.waitFor();
        assert.equal(await secondCard.getByRole("button", { name: "View assignments" }).count(), 0);
        await firstCard.getByRole("button", { name: "View assignments" }).click();
        await heading("Assignment Overview").waitFor();
        const assignmentSearch = main.getByLabel("Find an assignment");
        await assignmentSearch.waitFor();
        const dueBy = main.getByRole("textbox", { name: "Due by", exact: true });
        const submissionFilter = main.getByLabel("Submission status");
        await assignmentSearch.fill("Sample");
        await submissionFilter.selectOption("late");
        await dueBy.fill("01/01/2025");
        await dueBy.press("Tab");
        assert.equal(await dueBy.inputValue(), "01/01/2025");
        const dateHint = main.getByText(/Clear the date to include work without a deadline/);
        await dateHint.waitFor();
        await checkWidth(page, "Parent due date guidance");
        await main.getByRole("button", { name: "Clear filters", exact: true }).click();
        assert.ok(await assignmentSearch.evaluate(node => node === document.activeElement));
        assert.equal(await assignmentSearch.inputValue(), "");
        assert.equal(await submissionFilter.inputValue(), "all");
        assert.equal(await dueBy.inputValue(), "");
        assert.equal(await dateHint.count(), 0);
        await checkWidth(page, "Parent assignment filters");
        await capture(page, "parent-assignment-filters");
        assert.equal(await selector.inputValue(), ids[0]);
        // Only decorate an already authorized fixture learner. Leave consent untouched.
        const withStatuses = async route => {
          const response = await route.fetch();
          const json = await response.json();
          const learner = json.links.find(item => item.id === ids[0]);
          if (learner?.shareAssignments) {
            learner.assignments = ["submitted", "late", "pending"].map((status, i) => ({
              roomId: "test-class", roomName: "Algebra", assignmentId: "item-" + i,
              title: "Worksheet " + (i + 1), kind: "assignment", status,
              dueAt: "2026-01-10T12:00:00Z", submittedAt: i < 2 ? "2026-01-1" + i + "T10:00:00Z" : null,
              correct: null, total: null, accuracy: null,
            }));
          }
          await route.fulfill({response, json});
        };
        await page.route(parentLinks, withStatuses);
        try {
          await main.getByRole("button", { name: "Refresh", exact: true }).click();
          await main.getByText("Showing 3 of 3 assignments").waitFor();
          for (const [filter, titles] of [["submitted", [1, 2]], ["on-time", [1]], ["late", [2]]]) {
            await submissionFilter.selectOption(filter);
            await main.getByText("Showing " + titles.length + " of 3 assignments").waitFor();
            assert.deepEqual(await main.getByRole("heading", { name: /^Worksheet / }).allTextContents(),
              titles.map(n => "Worksheet " + n));
          }
          await capture(page, "parent-late-work");
        } finally {
          await page.unroute(parentLinks, withStatuses);
        }
        await openFromSearch("My Children");
        await secondCard.getByRole("button", { name: "View progress" }).click();
        await score.waitFor();
        assert.equal(await selector.inputValue(), ids[1]);
        await openFromSearch("Notifications");
        await main.getByText("Progress and assignments", {exact:true}).waitFor();
        await change(0,"assignments",false);
        await main.getByText("Progress only", {exact:true}).nth(1).waitFor();
        await openFromSearch("Assignment Overview");
        await main.getByRole("heading", { name: "Assignment sharing is off" }).waitFor();
        assert.equal(await selector.inputValue(), ids[1]);
        // A different signed-in device revokes access while this tab stays open.
        const removed = main.getByText(/Second learner can share assignment summaries/);
        await removed.waitFor();
        await revoke(1);
        await removed.waitFor({state:"detached",timeout:1500});
        const remaining = main.getByText(/First learner can share assignment summaries/);
        // A withdrawn selection must not silently replace an open report
        // with a sibling's data. Only an explicit choice can reopen it.
        await main.getByText("The previous connection is no longer available. Select a learner to continue.", {exact:true}).waitFor({timeout:10000});
        assert.equal(await selector.inputValue(), "");
        assert.equal(await remaining.count(), 0);
        assert.equal(await main.getByText(/Second learner/).count(), 0);
        await selector.selectOption(ids[0]);
        await remaining.waitFor({timeout:10000});
        assert.equal(await selector.inputValue(), ids[0]);
        assert.equal(await main.getByText(/Second learner/).count(), 0);
        await main.getByRole("button", { name: "Refresh", exact: true }).click();
        await remaining.waitFor();
        assert.equal(await selector.inputValue(), ids[0]);
        await revoke(0);
        await main.getByRole("heading", {name:"No approved learner connections yet"}).waitFor({timeout:10000});
        assert.equal(await main.getByText(/First learner/).count(), 0);
        console.log("PASS: multi-learner selection and live revocation from separate signed-in sessions.");
        await openFromSearch("connection requests");
        await main.getByLabel("Student's SAT Studio email").waitFor();
      }
      if (role === "admin") {
        await openFromSearch("Overview");
        await main.getByRole("button", { name: /^View activity/ }).press("Enter");
        await main.locator("#admin-permission-activity:focus").waitFor();
        for (const screen of ["Role Permissions", "Security Center"]) {
          await openFromSearch(screen);
          await heading(screen).waitFor();
          const permissions = main.locator(".permission-list");
          await permissions.waitFor();
          assert.deepEqual(await permissions.locator("dt").allTextContents(),
            ["Student", "Instructor", "Parent", "Learning center", "Administrator"]);
          await checkWidth(page, screen + " permissions");
          if (screen === "Security Center") await capture(page, "admin-security-roles");
        }
        await page.route("**/api/admin/directory?*", route => route.fulfill({
          status: 503, json: { error: "Directory unavailable" },
        }), { times: 1 });
        await openFromSearch("User Management");
        const directory = main.getByRole("region", { name: "Admin account directory" });
        await directory.getByText("Directory unavailable").waitFor();
        assert.equal(await directory.getByText("No accounts on this page.").count(), 0);
        await directory.getByRole("button", { name: "Retry directory" }).click();
        await directory.getByRole("button", { name: "Manage", exact: true }).first().click();
        const editor = main.getByRole("heading", { name: "Manage accounts and staff roles" });
        assert.ok(await editor.evaluate(node => node === document.activeElement));
        await main.getByRole("button", { name: "Find user", exact: true }).waitFor();
        await main.locator("#admin-user-name").waitFor();
        for (const currentRole of ["parent", "center"]) {
          await main.getByLabel("Registered email").fill(currentRole + "@example.test");
          await main.getByRole("button", { name: "Find user" }).click();
          await main.locator("#admin-user-role option:checked", { hasText: currentRole === "parent" ? "Parent" : "Learning center" }).waitFor({ state: "attached" });
          const accountRole = main.getByLabel("Account role");
          assert.equal(await accountRole.inputValue(), currentRole);
          await accountRole.selectOption("student");
          await main.getByRole("button", { name: "Review role change" }).click();
          const review = main.getByRole("region", { name: "Review account role change" });
          await review.getByRole("note").filter({ hasText: /switch to the student workspace/ }).waitFor();
          await review.getByRole("button", { name: "Cancel review" }).click();
          assert.equal(await accountRole.inputValue(), currentRole);
        }
        await main.getByRole("button", { name: "Review staff requests" }).click();
        await main.getByRole("region", { name: "Pending staff approvals" }).waitFor();
        await checkStaffReviewRecovery({ page, main, checkWidth });
        await openFromSearch("Integrations");
        const sendTest = main.getByRole("button", { name: "Send delivery test" });
        await sendTest.click();
        await main.getByRole("status").filter({ hasText: "Check the configured inbox for delivery" }).waitFor();
        assert.equal(await main.getByRole("link", { name: "View support contact" }).getAttribute("href"), "/help#contact-support");
        await openFromSearch("Platform Analytics");
        const refresh = main.getByRole("button", { name: "Refresh", exact: true });
        await main.getByRole("heading", { name: "Platform overview" }).waitFor();
        assert.equal(await refresh.count(), 1);
        const [analyticsResponse] = await Promise.all([
          page.waitForResponse((response) =>
            new URL(response.url()).pathname === "/api/admin/analytics" && response.ok()),
          refresh.click(),
        ]);
        const {activity} = await analyticsResponse.json();
        const usage = main.getByRole("region", { name: "Usage events", exact: true });
        const period = usage.getByRole("combobox", { name: "Activity period" });
        await usage.locator("summary").press("Enter");
        const numbers = nodes => nodes.map(node => Number(node.textContent.replaceAll(",", "")));
        for (const days of [30, 7]) {
          await period.selectOption(String(days));
          const data = activity.daily.slice(-days).reverse();
          const dates = await usage.locator("time").evaluateAll(nodes => nodes.map(node => node.dateTime));
          assert.deepEqual(dates, data.map(day => day.date));
          const counts = data.map(({events}) =>
            [events["sign-in"], events["workspace-save"], events["practice-grade"]]);
          assert.deepEqual(await usage.locator("dd").evaluateAll(numbers), counts.flat());
          assert.deepEqual(await usage.locator("[aria-live] strong").evaluateAll(numbers),
            [0, 1, 2].map(i => counts.reduce((sum, row) => sum + row[i], 0)));
        }
        await page.setViewportSize({ width: 320, height: 720 });
        await checkWidth(page, "Admin daily activity");
        const spaced = await usage.locator("[aria-live] strong").evaluateAll(totals =>
          totals.length === 3 && totals.every(total =>
            total.getBoundingClientRect().left - total.previousElementSibling.getBoundingClientRect().right >= 8));
        assert.ok(spaced, "Each event count must be separated from its label");
        await capture(page, "admin-activity-week-320");
      }
      console.log("PASS: " + role + " navigation, themes and Help shortcuts.");
      await context.close();
    }
    // Separate contexts isolate cookies and browser storage. Keep the
    // student and instructor in order (they share a classroom and messages).
    // The admin checks read the directory after all account changes finish.
    const roles = Object.entries(cookies);
    const checkGroup = async entries => {
      for (const entry of entries) await checkRole(entry);
    };
    const results = await Promise.allSettled([
      checkGroup(roles.filter(([role]) => role === "student" || role === "instructor")),
      checkGroup(roles.filter(([role]) => !["student", "instructor", "admin"].includes(role))),
    ]);
    for (const result of results) if (result.status === "rejected") throw result.reason;
    await checkGroup(roles.filter(([role]) => role === "admin"));
    assert.deepEqual(overflows, [], "Pages must fit all tested viewports");
    assert.deepEqual(issues, [], "No uncaught browser exceptions");
    console.log(
      "PASS: Chromium public links, all five role menus in light and dark, Help, and Question Bank practice filters.",
    );
  } finally {
    await browser.close();
  }
}
