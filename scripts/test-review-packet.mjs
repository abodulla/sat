import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

export async function verifyReviewPacket() {
  const dir = await mkdtemp(join(tmpdir(), "sat-review-test-"));
  let browser;
  try {
    execFileSync(
      process.execPath,
      ["--experimental-strip-types", "scripts/review-content.mjs", "--packet"],
      { env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir } },
    );
    const [folder] = await readdir(dir);
    assert.match(folder, /^sat-content-review-/);
    const packet = join(dir, folder, "index.html");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({
      offline: true,
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (req) => {
      if (/^https?:/.test(req.url()))
        errors.push("Network request from private review");
    });
    const html = await readFile(packet, "utf8");
    await page.setContent(html);
    assert.equal(await page.locator("#jump option").count(), 1710);
    await page.selectOption("#group", "Protected exam");
    assert.equal(await page.locator("#jump option").count(), 196);
    await page.click("#reveal");
    assert.equal(await page.locator("#key").innerText(), "");
    await page.fill("#solution", "Isolated test reasoning");
    await page.click("#reveal");
    assert.ok((await page.innerText("#key")).length > 20);
    await page.fill("#reviewer", "Fictional reviewer");
    await page.selectOption("#academic", "Needs revision");
    await page.click("#record");
    assert.match(await page.innerText("#feedback"), /academic evidence/);
    await page.fill("#notes", "Isolated test only");
    await page.click("#record");
    const downloaded = page.waitForEvent("download");
    await page.click("#export");
    const saved = await (await downloaded).path();
    const notes = JSON.parse(await readFile(saved, "utf8"));
    assert.equal(notes.records.length, 1);
    assert.equal(notes.records[0].rights, "Pending");
    await page.setContent("<!doctype html><title>Review</title>");
    await page.reload();
    await page.setContent(html);
    await page.setInputFiles("#file", saved);
    await page.getByText("Notes loaded for this edition.").waitFor();
    notes.records[0].sha256 = "invalid";
    await page.setInputFiles("#file", {
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(notes)),
    });
    await page.getByText(/No notes changed/).waitFor();
    await page.selectOption("#group", "Video and transcript");
    await page.locator("video").evaluate(async (clip) => {
      clip.muted = true;
      await clip.play();
      clip.pause();
    });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      true,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: offline review packet, independent solution, matching fingerprints, private notes export, rejection of stale notes and mobile playback.",
    );
  } finally {
    await browser?.close();
    await rm(dir, { recursive: true, force: true });
  }
}
