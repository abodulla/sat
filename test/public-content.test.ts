import test from "node:test";
import assert from "node:assert/strict";
import {
  PUBLIC_PAGES,
  PUBLIC_PAGE_KEYS,
  isPublicPageKey,
} from "../features/marketing/publicContent.ts";
import { PUBLIC_NAVIGATION } from "../features/marketing/navigation.ts";

test("every public navbar link has a full page and a unique route", () => {
  const paths = PUBLIC_NAVIGATION.map((entry) => entry.href);
  assert.equal(new Set(paths).size, paths.length);
  assert.deepEqual(
    [...paths].sort(),
    PUBLIC_PAGE_KEYS.map((slug) => "/" + slug).sort(),
  );
  for (const slug of PUBLIC_PAGE_KEYS) {
    assert.ok(isPublicPageKey(slug));
    assert.equal(PUBLIC_PAGES[slug].navLabel.length > 0, true);
  }
  assert.equal(isPublicPageKey("not-a-public-page"), false);
});

test("each destination supplies substantial useful content", () => {
  for (const slug of PUBLIC_PAGE_KEYS) {
    const page = PUBLIC_PAGES[slug];
    assert.ok(page.title.length >= 25, slug + " needs a complete title");
    assert.ok(page.lead.length >= 85, slug + " needs an overview");
    assert.ok(page.summary.length >= 140, slug + " needs useful context");
    assert.ok(page.sections.length >= 4, slug + " needs detailed sections");
    assert.ok(page.questions.length >= 4, slug + " needs helpful FAQs");
    assert.ok(page.note.length >= 60, slug + " needs limitations");
    const ids = page.sections.map((section) => section.id);
    assert.equal(new Set(ids).size, ids.length, slug + " duplicate section IDs");
    for (const section of page.sections) {
      assert.ok(section.description.length > 45, slug + " weak description");
      assert.ok(section.cards.length >= 3, slug + " incomplete section");
      for (const card of section.cards) {
        assert.ok(card.title && card.body.length >= 70, slug + " thin card");
      }
    }
    for (const related of page.related) {
      assert.ok(isPublicPageKey(related));
      assert.notEqual(related, slug);
    }
  }
});

test("parent and center content distinguishes implemented review workflows from production", () => {
  const family = PUBLIC_PAGES.families;
  const cards = family.sections.flatMap(section => section.cards);
  assert.ok(cards.some(card => card.status === "In development"),
    "New consent-based workflows must be identified as review-stage implementation.");
  assert.ok(cards.some(card => card.status === "Planned"),
    "Unimplemented organization and release features must remain planned.");
  assert.match(family.note, /not public production/i);
  assert.match(family.summary, /draft review build/i);
  assert.match(family.questions[0].answer, /not yet deployed/i);
});

test("official links use HTTPS, and independent practice has a disclaimer", () => {
  for (const page of Object.values(PUBLIC_PAGES)) {
    for (const link of page.links ?? []) {
      assert.equal(new URL(link.href).protocol, "https:");
    }
  }
  assert.match(PUBLIC_PAGES["digital-sat"].note, /not an official/i);
});
