import assert from "node:assert/strict";
import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const viewports = {
  wide: { width: 1920, height: 1080 },
  desktop: { width: 1440, height: 900 },
  laptop: { width: 1100, height: 768 },
  compact: { width: 1024, height: 768 },
  tablet: { width: 820, height: 1024 },
  portrait: { width: 768, height: 1024 },
  narrow: { width: 320, height: 740 },
  mobile: { width: 360, height: 800 },
};

const destinations = [
  ["dashboard", "Overview", "Student overview"],
  ["exams", "SAT Exams", "SAT Exam Simulator"],
  ["practice", "Practice", "Choose your next practice set"],
  ["question-bank", "Question Bank", "Question Bank"],
  ["concepts", "Lessons", "Browse SAT lessons"],
  ["vocabulary", "Vocabulary", "Vocabulary flashcards"],
  ["methodology", "SAT Resources", "SAT Resources"],
  ["mistakes", "Mistake-to-Mastery", "Mistake-to-Mastery"],
  ["insights", "Analytics", "Performance analytics"],
  ["history", "Score Progress", /score progress/i],
  ["plan", "Study Planner", /study planner/i],
  ["calendar", "Calendar", /study calendar/i],
  ["bookmarks", "Saved Questions", /saved questions/i],
  ["classrooms", "My Classrooms", "My Classrooms"],
  ["student-assignments", "Assignments", "My Assignments"],
  ["student-teachers", "My Teachers", "My Teachers"],
  ["student-messages", "Messages", "Instructor messages"],
  ["tutor", "AI Study Tutor", "Ask the AI Study Tutor"],
  ["agent", "AI Study Agent", "AI Study Agent"],
  ["student-notifications", "Notifications", "Notifications"],
  ["student-parent-access", "Parent Connections", "Parent Connections"],
  ["billing", "Plans & Billing", "Plans & billing"],
  ["settings", "Profile & Settings", "Personal information"],
  ["help", "Help & guides", "What do you need help with?"],
  ["add-test", null, "Log your SAT result"],
  ["daily", null, /^Your (?:starter|personalized) 60-minute plan$/],
];

const shell = page => page.locator(".role-layout.role-student");
const themeAttribute = "data-workspace-theme";
const variantAttribute = "data-workspace-variant";
const rootSelector = (name, value) => `.role-layout.role-student[${name}="${value}"]`;

export async function switchStudentWorkspace(page, experience) {
  const root = shell(page);
  await root.waitFor();
  assert.ok(availableWorkspaceModes.includes(experience), "Unavailable test layout " + experience);
  if (!dynamicWorkspaceEnabled) {
    assert.equal(await root.getAttribute(variantAttribute), "ai");
    assert.equal(await page.locator("#workspace-experience-switch, #student-workspace-setting").count(), 0);
  }
  if (await root.getAttribute(variantAttribute) === experience) return;
  const currentView = new URL(page.url()).searchParams.get("view");
  const currentTheme = await root.getAttribute(themeAttribute);
  await page.getByRole("button", { name: "Switch workspace", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Switch workspace", exact: true });
  const name = experience === "dynamic" ? "Dynamic Workspace" : "AI Workspace";
  await dialog.getByText(name, { exact: true }).click();
  assert.equal(await dialog.getByRole("radio", { name, exact: true }).isChecked(), true);
  await dialog.getByRole("button", { name: "Apply workspace", exact: true }).click();
  await page.locator(rootSelector(variantAttribute, experience)).waitFor();
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.id === "workspace-experience-switch");
  assert.equal(new URL(page.url()).searchParams.get("view"), currentView, "Switching preserves the current view");
  assert.equal(await root.getAttribute(themeAttribute), currentTheme, "Switching preserves the current appearance");
}

export async function visitStudentWorkspacePages(page, { artifactDir, reopen }) {
  const root = shell(page);
  const main = page.locator("#workspace-main-content");
  const results = [];
  const issues = [];
  const accessibility = [];
  let checkpoint;
  let failure;
  const observeError = error => issues.push(error.message);
  page.on("pageerror", observeError);
  await page.emulateMedia({ reducedMotion: "reduce" });
  if (artifactDir) await mkdir(artifactDir, { recursive: true });

  async function openPage(id, label) {
    if (label) {
      await page.keyboard.press("Control+k");
      const palette = page.getByRole("dialog", { name: "Quick navigation", exact: true });
      await palette.getByRole("searchbox").fill(label);
      await palette.getByRole("button", { name: label, exact: true }).click();
    } else {
      const response = await page.goto("/?view=" + id, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200);
    }
    await page.locator(`.role-layout.role-student[data-page="${id}"]`).waitFor();
    await page.waitForURL(url => (url.searchParams.get("view") ?? "dashboard") === id);
  }

  async function fitPage(id, variant, theme) {
    for (const [device, viewport] of Object.entries(viewports)) {
      await page.setViewportSize(viewport);
      const dimensions = await main.evaluate(element => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        main: element.clientWidth,
        content: element.scrollWidth,
      }));
      const fits = dimensions.document <= dimensions.viewport + 2 &&
        dimensions.content <= dimensions.main + 2;
      if (id === "dashboard") {
        const image = await root.locator(".main").evaluate(element => getComputedStyle(element).backgroundImage);
        if (variant === "ai") {
          assert.ok(image.includes(`/workspace-art/student-${theme}.svg`), `AI ${theme} artwork missing on ${device}`);
        } else {
          assert.ok(!image.includes("/workspace-art/student-"), "Dynamic keeps its own background");
        }
      }
      if (id === "methodology" && viewport.width <= 360) {
        const tabs = await main.locator(".sat-guide__tabs button").evaluateAll(buttons =>
          buttons.map(button => {
            const rect = button.getBoundingClientRect();
            const range = document.createRange();
            const text = Array.from(button.childNodes).find(node =>
              node.nodeType === Node.TEXT_NODE && node.textContent.trim());
            range.selectNodeContents(text);
            return { top: rect.top, label: button.innerText, height: rect.height,
              fits: button.scrollWidth <= button.clientWidth + 1, lines: range.getClientRects().length };
          }));
        assert.equal(tabs.length, 4);
        assert.equal(new Set(tabs.map(tab => tab.top)).size, 2, "Resource tabs span two rows");
        assert.ok(tabs.every(tab => tab.fits && tab.height >= 44 && tab.lines <= 2), JSON.stringify(tabs));
      }
      if (id === "help" && viewport.width <= 360) {
        const icons = main.locator(".help-center__topic-icon svg");
        assert.ok(await icons.count() > 0);
        assert.equal(await icons.count(), await main.locator(".help-center__topic-icon svg:visible").count(),
          "Every Help tile should display its icon on " + variant + " " + theme);
      }
      if (id === "practice" && viewport.width <= 360) {
        const quickStart = main.getByRole("button", { name: "Start up to 8 questions", exact: true });
        await quickStart.waitFor();
        assert.ok(await quickStart.isEnabled(), "The default mobile set must be ready to start");
        const top = await quickStart.evaluate(button => button.getBoundingClientRect().top + window.scrollY);
        assert.ok(top < viewport.height - 44, "Students can start a practice set from the first mobile screen");
      }
      if (id === "dashboard" && variant === "ai" && viewport.width >= 1210) {
        const insights = main.locator(".student-insights > summary");
        await insights.click();
        const panels = await main.locator(".hybrid-student-top-panels, .student-score-card, .student-overall-progress")
          .evaluateAll(nodes => nodes.map(node => {
            const { top, right, bottom, left } = node.getBoundingClientRect();
            return { top, right, bottom, left };
          }));
        assert.equal(panels.length, 3);
        const [tasks, score, progress] = panels;
        assert.ok(Math.max(tasks.bottom, score.bottom) <= progress.top && Math.abs(score.top - tasks.top) <= 1 &&
          tasks.right <= score.left && progress.bottom > progress.top, `AI ${theme} ${device} tasks and score share the row above detailed progress`);
        await insights.click();
      }
      if (id === "dashboard" && variant === "ai" && device === "tablet") {
        const title = await root.locator(".student-topbar-page h1").evaluate(element => {
          const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight);
          return { height: element.clientHeight, lineHeight, width: element.clientWidth, content: element.scrollWidth };
        });
        assert.ok(title.height <= title.lineHeight + 1 && title.content <= title.width + 1,
          `The AI dashboard title fits on one line on tablet in ${theme}: ${JSON.stringify(title)}`);
      }
      if (id === "dashboard" && variant === "dynamic" && viewport.width <= 1060) {
        const cards = await main.locator(".hybrid-student-dashboard > :is(.hybrid-student-hero, .student-score-card, .hybrid-student-top-panels, .student-quick-actions)")
          .evaluateAll(nodes => nodes.map(node => {
            const { left, top, bottom, width } = node.getBoundingClientRect();
            return { left, top, bottom, width };
          }));
        assert.equal(cards.length, 4);
        for (const [index, card] of cards.entries()) {
          assert.ok(Math.abs(card.left - cards[0].left) <= 2 && Math.abs(card.width - cards[0].width) <= 2,
            `Dynamic ${theme} ${device} overview panels share the same column`);
          if (index > 0) assert.ok(card.top >= cards[index - 1].bottom - 2,
            `Dynamic ${theme} ${device} overview panels do not overlap`);
        }
      }
      const screenshot = artifactDir &&
        (id === "dashboard" || device === "desktop" || device === "mobile")
        ? `workspaces-${id}-${variant}-${theme}-${device}.png`
        : null;
      if (screenshot) {
        await page.evaluate(pageId => {
          const drill = pageId === "question-drill" ? document.querySelector(".bank-drill") : null;
          const top = drill ? drill.getBoundingClientRect().top + window.scrollY - 105 : 0;
          window.scrollTo({ top, behavior: "instant" });
        }, id);
        await page.screenshot({
          path: join(artifactDir, screenshot),
          animations: "disabled",
        });
      }
      results.push({ page: id, variant, theme, device, viewport, fits, dimensions, screenshot });
    }
  }

  async function verifyDynamicTabSpacing(areas) {
    const labels = await areas.locator('[role="tab"] > span').evaluateAll(elements => {
      return elements.map(element => {
        const { left, right } = element.getBoundingClientRect();
        return { name: element.textContent, left, right };
      });
    });
    assert.equal(labels.length, 4);
    for (const [index, label] of labels.slice(1).entries()) {
      const preceding = labels[index];
      assert.ok(label.left - preceding.right >= 3,
        `Dynamic navigation separates ${preceding.name} and ${label.name}`);
    }
  }

  async function verifyDynamicNavigation() {
    const sidebar = page.locator("#workspace-navigation");
    const areas = sidebar.getByRole("tablist", { name: "Student areas" });
    const study = areas.getByRole("tab", { name: "Study", exact: true });
    const plan = areas.getByRole("tab", { name: "Plan", exact: true });
    await study.click();
    await study.press("ArrowRight");
    assert.equal(await plan.getAttribute("aria-selected"), "true");
    assert.ok(await plan.evaluate(element => element === document.activeElement));
    await sidebar.getByRole("tabpanel", { name: "Plan", exact: true })
      .getByRole("button", { name: "Calendar", exact: true }).click();
    await page.waitForURL("/?view=calendar");
    await page.setViewportSize(viewports.tablet);
    await verifyDynamicTabSpacing(areas);
    await page.setViewportSize(viewports.desktop);
  }

  async function contrastAgainst(text, surface) {
    const foreground = await text.evaluate(element => getComputedStyle(element).color);
    const background = await surface.evaluate(element => getComputedStyle(element).backgroundColor);
    function luminance(color) {
      const channels = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1);
      assert.ok(channels, `Expected an opaque RGB color, received ${color}`);
      const [red, green, blue] = channels.map(channel => {
        const srgb = Number(channel) / 255;
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
      });
      return red * 0.2126 + green * 0.7152 + blue * 0.0722;
    }
    const sorted = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (sorted[0] + 0.05) / (sorted[1] + 0.05);
  }

  async function verifyMobileOverlay(dialog) {
    const dimensions = await dialog.evaluate(element => {
      const { left, right } = element.getBoundingClientRect();
      const overflow = Array.from(element.querySelectorAll("*"))
        .filter(child => child.getBoundingClientRect().right > right + 2)
        .slice(0, 8)
        .map(child => child.tagName + "." + child.getAttribute("class"));
      return { left, right, viewport: window.innerWidth, content: element.scrollWidth, inner: element.clientWidth, overflow };
    });
    assert.ok(dimensions.left >= -1 && dimensions.right <= dimensions.viewport + 1 &&
      dimensions.content <= dimensions.inner + 2,
      `The mobile dialog fits without horizontal scrolling: ${JSON.stringify(dimensions)}`);
  }

  async function verifyAccessibility(variant, theme) {
    await page.setViewportSize(viewports.desktop);
    const skip = page.getByRole("link", { name: "Skip to main content", exact: true });
    await skip.focus();
    assert.equal(await skip.evaluate(element => getComputedStyle(element).clipPath), "none");
    const skipContrast = await contrastAgainst(skip, skip);
    assert.ok(skipContrast >= 4.5, `Skip link contrast ${skipContrast.toFixed(2)}:1`);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");

    await page.setViewportSize(viewports.narrow);
    const bar = root.locator(variant === "dynamic" ? ".dynamic-topbar" : ".topbar");
    const help = bar.getByRole("button", { name: "Help & guides", exact: true });
    await help.press("Enter");
    await main.getByRole("searchbox", { name: "Search guides" }).waitFor();
    await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");
    await bar.getByRole("heading", { name: "Help & guides", exact: true }).waitFor();
    assert.ok(await bar.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await page.setViewportSize(viewports.desktop);

    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "Quick navigation", exact: true });
    const search = palette.getByRole("searchbox", { name: "Search SAT Studio pages", exact: true });
    await search.waitFor();
    assert.ok(await search.evaluate(element => element === document.activeElement));
    await search.fill("Calendar");
    const result = palette.getByRole("button", { name: "Calendar", exact: true });
    await result.waitFor();
    await page.keyboard.press("Enter");
    await page.waitForURL(url => url.searchParams.get("view") === "calendar");
    await palette.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");

    await page.setViewportSize(viewports.mobile);
    const toggle = page.locator("#workspace-mobile-toggle");
    await page.getByRole("button", { name: "Open navigation", exact: true }).and(toggle).waitFor();
    assert.equal(await toggle.getAttribute("aria-controls"), "workspace-navigation");
    await toggle.press("Enter");
    const drawer = page.getByRole("dialog", { name: "Workspace navigation", exact: true });
    const close = drawer.getByRole("button", { name: "Close menu", exact: true });
    await close.waitFor();
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    const drawerMotion = await drawer.evaluate(element => {
      const style = getComputedStyle(element);
      return { animation: style.animationName, transition: style.transitionDuration };
    });
    assert.deepEqual(drawerMotion, { animation: "none", transition: "0s" });
    await verifyMobileOverlay(drawer);
    if (variant === "dynamic") {
      await verifyDynamicTabSpacing(drawer.getByRole("tablist", { name: "Student areas" }));
    }
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Close menu");
    await page.keyboard.press("Control+k");
    assert.equal(await page.locator('[role="dialog"][aria-label="Quick navigation"]').count(), 0, "Search remains closed while the modal drawer is open");
    if (artifactDir) {
      await page.screenshot({ path: join(artifactDir, `workspaces-navigation-${variant}-${theme}-mobile.png`) });
    }
    await close.press("Shift+Tab");
    if (variant === "dynamic") {
      const brand = drawer.getByRole("button", { name: "SAT Studio overview", exact: true });
      assert.ok(await brand.evaluate(element => element === document.activeElement));
      await brand.press("Shift+Tab");
    }
    assert.ok(await drawer.getByRole("button", { name: "Sign out", exact: true })
      .evaluate(element => element === document.activeElement));
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.id === "workspace-mobile-toggle");
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    await toggle.press("Enter");
    await drawer.getByRole("button", { name: "Study Planner", exact: true }).click();
    await page.waitForURL(url => url.searchParams.get("view") === "plan");
    await drawer.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");

    const switcher = page.getByRole("button", { name: "Switch workspace", exact: true });
    if (!dynamicWorkspaceEnabled) {
      assert.equal(await switcher.count(), 0);
      assert.equal(await page.locator("#workspace-experience-title").count(), 0);
      accessibility.push({ variant, theme, skipContrast, dialogContrast: null, navigation: "pass", reducedMotion: "pass" });
      return;
    }
    await switcher.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Switch workspace", exact: true });
    await dialog.waitFor();
    await verifyMobileOverlay(dialog);
    assert.equal(await dialog.evaluate(element => getComputedStyle(element).animationName), "none");
    const description = dialog.getByText("Choose how your student workspace looks and feels. Your studies stay with your account.", { exact: true });
    const dialogContrast = await contrastAgainst(description, dialog);
    assert.ok(dialogContrast >= 4.5, `Workspace dialog contrast ${dialogContrast.toFixed(2)}:1`);
    await page.keyboard.press("Control+k");
    assert.equal(await page.locator('[role="dialog"][aria-label="Quick navigation"]').count(), 0, "Search remains closed while the workspace switch is open");
    if (artifactDir) {
      await page.screenshot({ path: join(artifactDir, `workspaces-switch-${variant}-${theme}-mobile.png`) });
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.id === "workspace-experience-switch");
    await switchStudentWorkspace(page, variant === "ai" ? "dynamic" : "ai");
    await switchStudentWorkspace(page, variant);
    accessibility.push({ variant, theme, skipContrast, dialogContrast, navigation: "pass", reducedMotion: "pass" });
  }

  try {
    assert.equal(await root.getAttribute(variantAttribute), "ai", "Existing students start in the AI Workspace");
    for (const variant of availableWorkspaceModes) {
      await page.setViewportSize(viewports.desktop);
      await switchStudentWorkspace(page, variant);
      if (variant === "dynamic") {
        await verifyDynamicNavigation();
        await reopen(async freshPage => {
          await freshPage.goto("/?view=calendar", { waitUntil: "domcontentloaded" });
          await freshPage.locator(rootSelector(variantAttribute, variant)).waitFor();
          await freshPage.locator("#workspace-main-content").getByRole("heading", { name: /study calendar/i, exact: true }).waitFor();
        });
      }
      for (const theme of ["light", "dark"]) {
        if (await root.getAttribute(themeAttribute) !== theme) {
          await page.getByRole("button", { name: `Switch to ${theme} mode`, exact: true }).click();
        }
        if (variant === "dynamic") {
          const palette = await root.evaluate(element => {
            const style = getComputedStyle(element);
            return {
              surface: style.getPropertyValue("--v2-surface").trim(),
              dynamicSurface: style.getPropertyValue("--dynamic-surface-raised").trim(),
              scheme: style.colorScheme,
            };
          });
          assert.ok(palette.dynamicSurface);
          assert.equal(palette.surface, palette.dynamicSurface, "Dynamic controls use their own surface token");
          assert.equal(palette.scheme, theme, "Native controls use the Dynamic appearance setting");
        }
        checkpoint = { page: "shell-accessibility", variant, theme };
        await verifyAccessibility(variant, theme);
        for (const [id, label, heading] of destinations) {
          checkpoint = { page: id, variant, theme };
          await page.setViewportSize(viewports.desktop);
          await openPage(id, label);
          await page.locator(rootSelector(variantAttribute, variant)).waitFor();
          assert.equal(await root.getAttribute(themeAttribute), theme);
          if (id==="question-bank" && await main.locator(".bank-library__breadcrumbs").count())
            await main.locator(".bank-library__breadcrumbs button").first().click();
          await main.getByRole("heading", { name: heading, exact: true }).first().waitFor();
          if (id === "billing") {
            await main.getByRole("tab", { name: "Benefits & usage", exact: true }).waitFor();
          }
          await fitPage(id, variant, theme);
          if (id === "exams") {
            await page.setViewportSize(viewports.desktop);
            await main.getByRole("button", { name: "Browse latest SAT exams", exact: true }).click();
            await main.getByRole("region", { name: "Latest SAT Exams", exact: true }).waitFor();
            await fitPage("exam-library", variant, theme);
            await page.setViewportSize(viewports.desktop);
            await main.getByRole("button", { name: "All exam categories", exact: true }).click();
            await main.getByRole("button", { name: "Open practice tests", exact: true }).click();
            await main.getByRole("button", { name: "Start 98-question practice", exact: true }).click();
            await main.getByRole("heading", { name: "Before you begin", exact: true }).waitFor();
            await fitPage("exam-launch", variant, theme);
          }
          if (id === "plan") {
            await main.getByRole("heading", { name: "Adaptive study plan", exact: true }).waitFor();
            await fitPage("adaptive-study-plan", variant, theme);
          }
          if (id === "question-bank") {
            await page.setViewportSize(viewports.desktop);
            await main.getByRole("button", { name: /^Math / }).click();
            await main.getByRole("button", { name: /^Problem Solving & Data Analysis / }).waitFor();
            await fitPage("question-bank-math", variant, theme);
            await page.setViewportSize(viewports.desktop);
            await main.getByRole("button", { name: /^Problem Solving & Data Analysis / }).click();
            await main.getByRole("timer", { name: "Question timer", exact: true }).waitFor();
            // The student may switch presentation during a drill. The selected
            // answer and active question must remain mounted in either design.
            if (theme === "light") {
              const drill = main.locator(".bank-drill");
              const questionId = await drill.getAttribute("data-question-id");
              assert.ok(questionId, "Question Bank provides an active question ID");
              const firstAnswer = drill.locator(".bank-question__option").first();
              await firstAnswer.click();
              assert.equal(await firstAnswer.getAttribute("aria-pressed"), "true");
              const alternative = variant === "ai" ? "dynamic" : "ai";
              if (dynamicWorkspaceEnabled) await switchStudentWorkspace(page, alternative);
              else await page.getByRole("button", { name: "Switch to dark mode", exact: true }).click();
              assert.equal(await drill.getAttribute("data-question-id"), questionId,
                "Switching workspace design preserves the active question");
              assert.equal(await firstAnswer.getAttribute("aria-pressed"), "true",
                "Switching workspace design preserves an unsubmitted answer");
              if (dynamicWorkspaceEnabled) await switchStudentWorkspace(page, variant);
              else await page.getByRole("button", { name: "Switch to light mode", exact: true }).click();
              assert.equal(await drill.getAttribute("data-question-id"), questionId,
                "Switching back preserves the question");
              assert.equal(await firstAnswer.getAttribute("aria-pressed"), "true",
                "Switching back preserves the selected answer");
            }
            await fitPage("question-drill", variant, theme);
          }
          if (id === "methodology") {
            await page.setViewportSize(viewports.desktop);
            const guide = main.locator(".sat-guide");
            await guide.getByRole("button", { name: "Official resources", exact: true }).click();
            await guide.getByRole("link", { name: "Open Bluebook practice", exact: true }).waitFor();
            await fitPage("sat-resources", variant, theme);
          }
        }
      }
    }

    checkpoint = { page: "appearance and plan access" };
    await page.setViewportSize(viewports.mobile);
    await openPage("settings", null);
    const appearance = main.getByRole("region", { name: "Workspace appearance", exact: true });
    const jumps = main.getByRole("navigation", {name: "Jump to settings"});
    for (const [label, id] of [["Academic profile", "profile-goal"],
      ...(dynamicWorkspaceEnabled ? [["Workspace", "student-workspace-setting"]] : []),
      ["Data recovery", "student-recovery"], ["Appearance", "appearance-heading"]]) {
      await jumps.getByRole("button", { name: label, exact: true }).press("Enter");
      await page.waitForFunction(id => document.activeElement?.id === id, id);
      await page.waitForFunction(id => {
        const rect = document.getElementById(id).getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= innerHeight && document.getElementById(id)
          .contains(document.elementFromPoint(rect.left + 4, rect.top + rect.height / 2));
      }, id);
    }
    if (!dynamicWorkspaceEnabled) {
      assert.equal(await jumps.getByRole("button", { name: "Workspace", exact: true }).count(), 0);
      assert.equal(await page.locator("#student-workspace-setting").count(), 0);
    }
    const system = appearance.getByRole("radio", { name: "System", exact: true });
    await page.emulateMedia({ colorScheme: "dark" });
    await system.check();
    await page.locator(rootSelector(themeAttribute, "dark")).waitFor();
    await page.emulateMedia({ colorScheme: "light" });
    await page.locator(rootSelector(themeAttribute, "light")).waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await system.waitFor();
    assert.ok(await system.isChecked(), "System survives a reload in the same browser");
    await appearance.getByRole("radio", { name: "Dark", exact: true }).check();
    await page.locator(rootSelector(themeAttribute, "dark")).waitFor();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.emulateMedia({ colorScheme: "light" });
    assert.equal(await root.getAttribute(themeAttribute), "dark", "An explicit theme overrides the device");
    const preview = appearance.locator(".appearance-preview");
    const save = appearance.getByRole("button", { name: "Save appearance", exact: true });
    await appearance.getByRole("combobox", { name: "Accent theme", exact: true }).selectOption("custom");
    await appearance.getByLabel("Custom accent color", { exact: true }).fill("#bf4323");
    await appearance.getByRole("combobox", { name: "Animation intensity", exact: true }).selectOption("off");
    await appearance.getByRole("combobox", { name: "Animation speed", exact: true }).selectOption("quick");
    await appearance.getByRole("combobox", { name: "Card corners", exact: true }).selectOption("rounded");
    await appearance.getByRole("combobox", { name: "Button shape", exact: true }).selectOption("pill");
    await appearance.getByRole("combobox", { name: "Corner radius", exact: true }).selectOption("12");
    await appearance.getByRole("combobox", { name: "Card shadows", exact: true }).selectOption("off");
    await appearance.getByRole("combobox", { name: "Visual effects", exact: true }).selectOption("plain");
    await appearance.getByRole("combobox", { name: "Dashboard layout", exact: true }).selectOption("progress");
    await appearance.getByRole("combobox", { name: "Sidebar layout", exact: true }).selectOption("compact");
    await appearance.getByRole("combobox", { name: "Chart colors", exact: true }).selectOption("high-contrast");
    await appearance.getByRole("combobox", { name: "Score chart", exact: true }).selectOption("points");
    assert.equal(await preview.getAttribute("data-appearance-accent"), "custom");
    const previewButton = preview.locator(".appearance-preview__button");
    assert.equal(await previewButton.evaluate(node => getComputedStyle(node).borderRadius), "999px");
    assert.ok(await contrastAgainst(previewButton, previewButton) >= 4.5);
    const previewCard = preview.locator(".appearance-preview__card").first();
    const previewStyle = await previewCard.evaluate(node => {
      const style = getComputedStyle(node);
      return [style.borderRadius, style.boxShadow, style.backgroundImage, style.animationName];
    });
    assert.deepEqual(previewStyle, ["12px", "none", "none", "none"]);
    assert.equal(await root.getAttribute("data-appearance-accent"), null, "Preview is local until saved.");
    await save.click();
    await appearance.getByText("Appearance saved to your account.", { exact: true }).waitFor();
    await page.locator(rootSelector("data-appearance-accent", "custom")).waitFor();
    const settingsFit = await main.evaluate(node => node.scrollWidth <= node.clientWidth + 2);
    assert.equal(settingsFit, true, "Appearance controls fit mobile.");
    if (artifactDir) {
      await appearance.screenshot({ path: join(artifactDir, "phase3-personalization-mobile.png"), animations: "disabled" });
    }
    await reopen(async freshPage => {
      await freshPage.goto("/?view=settings", { waitUntil: "domcontentloaded" });
      const settings = freshPage.getByRole("region", { name: "Workspace appearance", exact: true });
      await settings.getByLabel("Custom accent color", { exact: true }).waitFor();
      assert.equal(await settings.getByLabel("Custom accent color", { exact: true }).inputValue(), "#bf4323");
      assert.equal(await settings.getByRole("combobox", { name: "Animation intensity", exact: true }).inputValue(), "off");
      assert.equal(await settings.getByRole("combobox", { name: "Chart colors", exact: true }).inputValue(), "high-contrast");
      assert.equal(await settings.getByRole("combobox", { name: "Animation speed", exact: true }).inputValue(), "quick");
      assert.equal(await settings.getByRole("combobox", { name: "Sidebar layout", exact: true }).inputValue(), "compact");
    });
    await openPage("dashboard", null);
    await main.locator('[data-dashboard-layout="progress"]').waitFor();
    await openPage("agent", null);
    const premium = main.getByRole("complementary", { name: "Interactive AI lessons plan access", exact: true });
    for (const variant of availableWorkspaceModes.toReversed()) {
      await switchStudentWorkspace(page, variant);
      await premium.getByRole("button", { name: "View plans & billing", exact: true }).waitFor();
      assert.equal(await root.getAttribute("data-appearance-accent"), "custom");
      assert.equal(await root.locator(".main").evaluate(element => getComputedStyle(element).backgroundImage),
        "none", `Plain surfaces hide the ${variant} workspace artwork`);
      if (variant === "dynamic") {
        await page.setViewportSize(viewports.tablet);
        const sidebar = page.locator("#workspace-navigation");
        assert.ok(await sidebar.evaluate(element => element.clientWidth < 224), "Compact Dynamic sidebar uses less horizontal space.");
        await verifyDynamicTabSpacing(sidebar.getByRole("tablist", { name: "Student areas" }));
        await page.setViewportSize(viewports.mobile);
      }
      assert.deepEqual(await page.evaluate(async () => {
        const access = await fetch("/api/account/study-access", { cache: "no-store" });
        const coaching = await fetch("/api/agent/lesson", {
          method: "POST", headers: { "Content-Type": "application/json", "X-SAT-Request": "1" },
          body: JSON.stringify({ action: "start", category: "Algebra" }),
        });
        return [(await access.json()).features.coach, coaching.status];
      }), [0, 403], "Switching designs cannot unlock a paid AI lesson.");
    }
    await premium.getByRole("button", { name: "View plans & billing", exact: true }).click();
    await page.waitForURL(url => url.searchParams.get("view") === "billing");
    await openPage("settings", null);
    await appearance.getByRole("button", { name: "Reset to defaults", exact: true }).click();
    assert.equal(await preview.getAttribute("data-appearance-accent"), null);
    await save.click();
    await appearance.getByText("Appearance saved to your account.", { exact: true }).waitFor();
    assert.equal(await root.getAttribute("data-appearance-accent"), null);

    checkpoint = { page: "loading, error and retry" };
    const route = "**/api/account/learning-feature?feature=analytics.advanced*";
    let unblock;
    const release = new Promise(resolve => { unblock = resolve; });
    const failOnce = async intercepted => {
      await release;
      await intercepted.fulfill({status: 503, json: {error: "Study data temporarily unavailable."}});
    };
    await page.route(route, failOnce, {times: 1});
    try {
      await openPage("insights", null);
      await main.getByRole("status").filter({ hasText: "Loading saved study data" }).waitFor();
      unblock();
      const error = main.locator(".student-access-state");
      await error.getByRole("alert").waitFor();
      const recovered = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.ok() && url.pathname === "/api/account/learning-feature" &&
          url.searchParams.get("feature") === "analytics.advanced";
      });
      await error.getByRole("button", {name: "Retry"}).click();
      await recovered;
      await main.locator(".student-analytics").getByRole("heading", {name: "Performance analytics"}).waitFor();
      assert.equal(await error.count(), 0, "The real response replaces the retry state");
    } finally {
      unblock();
      await page.unroute(route, failOnce);
    }
    const layoutIssues = results.filter(result => !result.fits)
      .map(result => ({
        page: result.page, variant: result.variant, theme: result.theme,
        device: result.device, dimensions: result.dimensions,
      }));
    assert.deepEqual(layoutIssues, [], "Student workspace pages fit each tested viewport");
    assert.deepEqual(issues, [], "Available student workspaces render without uncaught browser exceptions");
    await page.setViewportSize(viewports.desktop);
    await switchStudentWorkspace(page, "ai");
    console.log(`PASS: student workspace matrix recorded ${results.length} browser viewport checks across ${availableWorkspaceModes.join(", ")} and both themes.`);
  } catch (error) {
    failure = { ...checkpoint, message: error.message };
    if (artifactDir) await page.screenshot({ path: join(artifactDir, "workspaces-matrix-failure.png") }).catch(() => {});
    throw error;
  } finally {
    page.off("pageerror", observeError);
    if (artifactDir) {
      const combinations = availableWorkspaceModes.flatMap(mode => [[mode, "light"], [mode, "dark"]]);
      const reportLabels = {
        exams: "Full SAT Exams",
        "exam-library": "Latest SAT Exams",
        "exam-launch": "Exam setup",
        "question-bank-math": "Question Bank Math topics",
        "question-drill": "Question Bank drill",
        methodology: "SAT Resources",
        "sat-resources": "Official SAT Resources",
        "adaptive-study-plan": "Adaptive Study Plan",
        "add-test": "Log a score",
        daily: "Daily Study Plan",
      };
      const rows = [...new Set(results.map(check => check.page))].map(id => {
        const label = reportLabels[id] ?? destinations.find(([pageId]) => pageId === id)?.[1]
          ?? id.replaceAll("-", " ");
        const summaries = combinations.map(([variant, theme]) => {
          const checks = results.filter(check =>
            check.page === id && check.variant === variant && check.theme === theme);
          return checks.length ? `${checks.filter(check => check.fits).length}/${Object.keys(viewports).length}` : "—";
        });
        return `| ${label} | ${summaries.join(" | ")} |`;
      });
      const report = [
        "# Student workspace layout checks",
        "",
        "Each cell counts passing viewport checks at 320, 360, 768, 820, 1024, 1100, 1440 and 1920 px. The JSON includes exact dimensions and screenshot filenames.",
        "",
        "| Page | " + combinations.map(([mode, theme]) => mode + " " + theme).join(" | ") + " |",
        "| --- |" + " --- |".repeat(combinations.length),
        ...rows,
        "",
        "| Workspace | Appearance | Skip link contrast | Switch dialog text contrast | Keyboard and reduced motion |",
        "| --- | --- | --- | --- | --- |",
        ...accessibility.map(({ variant, theme, skipContrast, dialogContrast }) =>
          `| ${variant} | ${theme} | ${skipContrast.toFixed(2)}:1 | ${dialogContrast === null ? "Absent" : dialogContrast.toFixed(2) + ":1"} | Pass |`),
        "",
        failure ? "The run stopped early. See the failure details in the JSON." : "All recorded layout checks passed.",
        "",
      ].join("\n");
      await Promise.all([
        writeFile(join(artifactDir, "student-workspace-matrix.json"),
          JSON.stringify({ checks: results, accessibility, browserErrors: issues, failure }, null, 2) + "\n"),
        writeFile(join(artifactDir, "student-workspace-matrix.md"), report),
      ]);
    }
  }
}
