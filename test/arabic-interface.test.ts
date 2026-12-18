import { HELP_TOPICS, HELP_ACTIONS } from "../features/help/helpContent.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { arabicLabel } from "../lib/domain/arabic-navigation.ts";
import { arabicInterface } from "../lib/domain/arabic-interface.ts";
import { PUBLIC_PAGES } from "../features/marketing/publicContent.ts";
import { LAUNCH_PAGES } from "../features/marketing/launchContent.ts";
import {
  explanations,
  methods,
  schoolGrades,
} from "../lib/domain/account-setup.ts";

const translated = (key: string) =>
  assert.match(arabicLabel(key), /[\u0600-\u06ff]/, key);

test("Public pages and policy copy retain their Arabic equivalents", () => {
  for (const page of Object.values(PUBLIC_PAGES)) {
    [page.title, page.lead, page.navLabel].forEach(translated);
    for (const section of page.sections) {
      translated(section.title);
      for (const card of section.cards)
        [card.title, card.body].forEach(translated);
    }
    for (const pair of page.questions ?? [])
      [pair.question, pair.answer].forEach(translated);
    for (const link of page.links ?? [])
      [link.label, link.description].forEach(translated);
    if (page.note) translated(page.note);
  }
  for (const page of Object.values(LAUNCH_PAGES)) {
    [page.title, page.intro, page.label].forEach(translated);
    for (const section of page.sections)
      [section.title, section.body].forEach(translated);
  }
});
test("Arabic onboarding choices and safety messages are localized without changing unknown strings", () => {
  [
    ...Object.values(methods),
    ...Object.values(explanations),
    ...schoolGrades,
    "Choose your role",
    "My Children",
    "Classroom join code",
    "Review answers",
    "Cancel booking",
    "Teacher feedback",
    "Verify your email",
    "Restore this backup",
    "Emergency pause",
  ].forEach(translated);
  for (const key of [
    "__proto__",
    "constructor",
    "Student 41",
    "3x + 5 = 17",
    "A1B2C3D4E5",
  ])
    assert.equal(arabicLabel(key), key);
  for (const [key, label] of Object.entries(arabicInterface)) {
    assert.ok(label.trim(), key);
    assert.doesNotMatch(label, /\uFFFD|\|/);
  }
});

test("Arabic Help covers each guide, answer and role shortcut", () => {
  for(const topic of HELP_TOPICS) {
    translated(topic.title);
    for (const guide of topic.guides) [guide.question,guide.answer].forEach(translated);
  }
  for (const actions of Object.values(HELP_ACTIONS))
    for (const action of actions) translated(action.label);
});
