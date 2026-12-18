import assert from "node:assert/strict";

// Route the API locally, including failure and retry. No key, account or
// assessment content leaves the browser while testing either build mode.
export async function checkCalculators(page, root, open) {
  const pattern = "https://www.desmos.com/**";
  const requests = [];
  const mock = async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname);
    if (requests.length === 2) return route.abort();
    await route.fulfill({
      contentType: "application/javascript",
      body: `
        function render(kind, container, options) {
          const field = document.createElement('input');
          field.setAttribute('aria-label', kind);
          field.dataset.options = JSON.stringify(options);
          container.appendChild(field);
          return {destroy() { field.remove(); }};
        }
        window.Desmos = {
          GraphingCalculator: render.bind(null, "Graph"),
          ScientificCalculator: render.bind(null, "Scientific")
        };
      `,
    });
  };
  await page.route(pattern, mock);
  try {
    await open();
    const choices = root.getByRole("group", { name: "Calculator options" });
    await choices.waitFor();
    if (await choices.getByRole("link").count()) {
      for (const tool of ["graphing", "scientific"]) {
        const link = choices.getByRole("link", { name: "Desmos " + tool });
        assert.equal(
          await link.getAttribute("href"),
          "https://www.desmos.com/testing/collegeboard/" + tool + "?lang=en",
        );
        assert.equal(await link.getAttribute("target"), "_blank");
        assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
      }
      assert.equal(await root.locator("iframe").count(), 0);
      assert.equal(requests.length, 0);
      return;
    }
    const graph = root.locator('iframe[title="Desmos graphing calculator"]');
    await graph.waitFor();
    assert.equal(await graph.getAttribute("sandbox"), "allow-scripts");
    const field = graph.contentFrame().getByLabel("Graph");
    await field.fill("x^2");
    assert.deepEqual(JSON.parse(await field.getAttribute("data-options")), {
      language: "en",
      images: false,
      folders: false,
      notes: false,
      defaultLogModeRegressions: true,
    });
    await choices.getByRole("button", { name: "Desmos scientific" }).click();
    await root.getByText(/Desmos couldn’t load/).waitFor();
    await root.getByRole("button", { name: "Try again" }).click();
    const scientific = root
      .frameLocator('iframe[title="Desmos scientific calculator"]')
      .getByLabel("Scientific");
    await scientific.fill("2+2");
    await choices.getByRole("button", { name: "Desmos graphing" }).click();
    assert.equal(await field.inputValue(), "x^2");
    assert.deepEqual(requests, Array(3).fill("/api/v1.13/calculator.js"));
    await choices.getByRole("button", { name: "Offline calculator" }).click();
  } finally {
    await page.unroute(pattern, mock);
  }
}

export async function checkStudyCalculators(base, cookie) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      baseURL: base,
      locale: "ar-EG",
      viewport: { width: 360, height: 820 },
    });
    const [name, value] = cookie.split(";")[0].split("=");
    await page.context().addCookies([{ name, value, url: base }]);
    await page.addInitScript(() =>
      localStorage.setItem("sat:menus:language", "ar"),
    );
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === base
        ? route.continue()
        : route.abort(),
    );
    await page.goto("/?view=methodology");
    const guide = page.locator(".sat-guide");
    await checkCalculators(page, guide, () =>
      guide.getByRole("button", { name: "Graphing Calculator" }).click(),
    );
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.equal(
      await page.locator('.menu-language,[dir="rtl"],[lang="ar"]').count(),
      0,
    );
    await guide.getByLabel("Graph equation").fill("x^2");
    await guide
      .getByRole("img", { name: "Graph of y = x^2", exact: true })
      .waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    console.log(
      "PASS: English calculator controls, Desmos options and local graphing at phone width.",
    );
  } finally {
    await browser.close();
  }
}
