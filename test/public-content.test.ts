import test from "node:test";
import assert from "node:assert/strict";
import {
  PUBLIC_PAGES,
  PUBLIC_PAGE_KEYS,
  isPublicPageKey,
} from "../features/marketing/publicContent.ts";
import { PUBLIC_NAVIGATION } from "../features/marketing/navigation.ts";
import { publicSeoOrigin } from "../features/marketing/seo.ts";
import { HELP_TOPICS, searchHelpTopics } from "../features/help/helpContent.ts";

test("the public navigation includes every information route and Help", () => {
  const paths = PUBLIC_NAVIGATION.map(({ href }) => href);
  assert.equal(new Set(paths).size, paths.length);
  assert.deepEqual(
    [...paths].sort(),
    [...PUBLIC_PAGE_KEYS.map((slug) => "/" + slug), "/help"].sort(),
  );
  assert.equal(isPublicPageKey("not-a-public-page"), false);
});

test("information pages provide distinct section anchors and related destinations", () => {
  for (const slug of PUBLIC_PAGE_KEYS) {
    assert.ok(isPublicPageKey(slug));
    const page = PUBLIC_PAGES[slug];
    assert.ok(
      page.title && page.lead && page.navLabel && page.sections.length > 1,
    );
    assert.equal(
      new Set(page.sections.map(({ id }) => id)).size,
      page.sections.length,
    );
    for (const section of page.sections) {
      assert.ok(section.title && section.cards.length > 1);
      assert.ok(section.cards.every(({ title, body }) => title && body));
    }
    for (const related of page.related) {
      assert.ok(isPublicPageKey(related));
      assert.notEqual(related, slug);
    }
  }
});

test("family content describes the separate approvals and current checkout limits", () => {
  const copy = PUBLIC_PAGES.families.sections
    .flatMap(({ cards }) => cards.map(({ body }) => body))
    .join(" ");
  assert.match(copy, /separate student consent/i);
  assert.match(copy, /additional approval for each classroom/i);
  assert.match(copy, /when gift checkout is available/i);
  assert.match(copy, /preserves the underlying classroom and learner records/i);
});

test("official links use HTTPS and independent practice has a disclaimer", () => {
  for (const page of Object.values(PUBLIC_PAGES)) {
    for (const link of page.links ?? [])
      assert.equal(new URL(link.href).protocol, "https:");
  }
  assert.match(PUBLIC_PAGES["digital-sat"].note ?? "", /not an official/i);
});

test("Help has stable topic anchors and covers account recovery and approvals", () => {
  assert.equal(
    new Set(HELP_TOPICS.map(({ id }) => id)).size,
    HELP_TOPICS.length,
  );
  assert.ok(HELP_TOPICS.some(({ id }) => id === "accounts"));
  assert.ok(HELP_TOPICS.some(({ id }) => id === "classrooms"));
  assert.ok(HELP_TOPICS.every(({ guides }) => guides.length > 0));
});

test("Help matches word prefixes without mixing AI with email or sign-in with assignments", () => {
  const questions = (query: string) =>
    searchHelpTopics(query).flatMap(({ guides }) =>
      guides.map(({ question }) => question),
    );
  assert.deepEqual(questions("AI"), ["When are AI tools available?"]);
  assert.deepEqual(searchHelpTopics("sign in").map(({ id }) => id), ["accounts"]);
  assert.deepEqual(questions("login"), ["Why can’t I sign in after registering?"]);
  assert.deepEqual(questions("RECOV passw"), questions("password reset"));
  assert.match(questions("history exam")[0], /resume an exam/);
  assert.match(questions("unsaved answers")[0], /exam answer/);
  assert.match(questions("cloud save")[0], /saving pauses/);
  assert.match(questions("score report")[0], /Score Progress/);
  assert.match(questions("child connection")[0], /connect with my child/);
  assert.deepEqual(questions("plans and gifts"), questions("plans & gifts"));
  assert.deepEqual(searchHelpTopics("  "), HELP_TOPICS);
  assert.deepEqual(searchHelpTopics("???"), []);
  assert.deepEqual(searchHelpTopics("no such guide"), []);
});

test("search indexing requires a production HTTPS origin", () => {
  const production = {
    NODE_ENV: "production",
    VERCEL_ENV: "production",
    SAT_PUBLIC_BASE_URL: "https://sat.example/",
  } as const;
  assert.equal(publicSeoOrigin(production)?.origin, "https://sat.example");
  assert.equal(publicSeoOrigin({ ...production, VERCEL_ENV: "preview" }), undefined);
  assert.equal(publicSeoOrigin({ ...production, SAT_STAGING: "1" }), undefined);
  assert.equal(publicSeoOrigin({ ...production, NODE_ENV: "development" }), undefined);

  for (const url of [
    "",
    "http://sat.example",
    "https://sat.example/practice",
    "https://sat.example/?preview=1",
    "https://sat.example/#home",
    "https://user:pass@sat.example",
  ]) {
    assert.equal(publicSeoOrigin({ ...production, SAT_PUBLIC_BASE_URL: url }), undefined);
  }
});
