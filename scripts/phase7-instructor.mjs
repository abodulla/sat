import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { checkLayout } from "./phase7-layout.mjs";
import { classroomRelease } from "./phase8-classroom.mjs";

// Invoke after phase6-teaching in the isolated teaching worker. Reuse its
// released, corrected class submissions and verified disposable identities.
export async function runInstructor({ request, base, cookieJars, adminId }) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const owner = "p6-owner",
    peer = "p6-grader",
    author = "p6-learner",
    reader = "p6-other",
    excluded = "p6-third";
  const ids = { admin: adminId };
  const api = (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(path, { user, body, status, method, expectedAccountId: ids[user] });
  for (const user of [owner, peer, author, reader, excluded])
    ids[user] = (await api(user, "/api/auth/me")).user.id;
  for (const mode of availableWorkspaceModes.toReversed()) {
    for (const u of [owner, author, reader, excluded]) {
      const url =
        u === owner
          ? "/api/account/role-experience?role=instructor"
          : "/api/account/workspace-experience";
      const { workspaceExperience: expectedWorkspaceExperience } = await api(
        u,
        url,
      );
      if (mode !== expectedWorkspaceExperience)
        await api(
          u,
          url,
          { expectedWorkspaceExperience, workspaceExperience: mode },
          200,
          "PUT",
        );
    }
    const title = "Reteaching " + mode;
    const { id } = (await api(owner, "/api/classrooms")).classrooms.find(
      (r) => r.name === title,
    );
    const path = "/api/classrooms/" + id;
    const drafts = (u, b, s) => api(u, path + "/workshop", b, s);
    const board = (u, b, s) => api(u, path + "/workshop?view=questions", b, s);
    await drafts(author, undefined, 403);
    await drafts(peer, undefined, 403);
    const { sources } = await drafts(owner);
    const { source, titles } = sources[0];
    assert.ok(titles.includes(title));
    const generate = (u, kind, s) =>
      api(
        u,
        "/api/assistant",
        {
          classroom: id,
          kind,
          source,
          confirmed: true,
          requestId: randomUUID(),
        },
        s,
      );
    await generate(peer, "lesson", 403);
    for (const kind of ["lesson", "quiz"]) {
      assert.match((await generate(owner, kind)).draft, /Review/);
      const save = {
        action: "save",
        text: "Private review " + mode,
        source,
        kind,
        expected: null,
      };
      const { draft } = await drafts(owner, save);
      await drafts(owner, save, 409);
      assert.equal((await drafts(owner)).draft.text, save.text);
      assert.ok(!JSON.stringify(await api(author, path)).includes(save.text));
      await drafts(owner, { action: "publish", expected: draft.id }, 400);
      await drafts(owner, { action: "discard", expected: draft.id });
      assert.equal((await drafts(owner)).draft, null);
    }
    const send = { action: "send", text: "Can I check by substitution?" };
    await board(peer, undefined, 403);
    await board(author, send, 409);
    await board(owner, { action: "resume" });
    await board(author, send);
    assert.deepEqual((await board(reader)).posts, []);
    const postId = (await board(owner)).posts[0].id;
    await board(author, { action: "approve", postId }, 403);
    await board(owner, { action: "approve", postId });
    const visible = await board(reader);
    assert.equal(visible.posts[0].text, send.text);
    for (const token of [author, ids[author], "alias", "author"])
      assert.ok(!JSON.stringify(visible).includes(token));
    await board(reader, { action: "report", postId, reason: "harassment" });
    assert.deepEqual((await board(owner)).posts[0].reasons, ["harassment"]);
    await board(reader, { action: "block", postId });
    await board(owner, { action: "approve", postId });
    assert.equal((await board(reader)).posts.length, 0);
    console.log(
      "PASS",
      mode,
      "I17/T06 classroom scope, private edits, approval, reports and blocks",
    );
    // R15. Archive the bank original used by this mode's corrected fixture.
    // A concurrent stale edit cannot rewrite version one or the released work.
    const current = async () => (await api(author, path)).room.submissions;
    const history = await current();
    const bank = "/api/question-bank";
    const original = (await api(owner, bank)).questions.find(
      (q) => "teacher-" + q.id + "-v1" === history[0].review[0].id,
    );
    assert.equal(original.version, 1);
    const archive = { action: "archive", id: original.id, expectedVersion: 1 };
    await api(owner, bank, archive);
    await api(owner, bank, archive, 409);
    const earlier = bank + "?id=" + original.id + "&version=1";
    await api(peer, earlier, undefined, 404);
    assert.deepEqual((await api(owner, earlier)).question, original);
    assert.deepEqual(await current(), history);
    console.log("PASS", mode, "R15 historical materials and released work");
    await classroomRelease({
      request,
      api,
      ids,
      base,
      cookieJars,
      owner,
      author,
      reader,
      peer,
      excluded,
      mode,
    });
    if (process.env.SAT_BROWSER_TESTS !== "1") continue;
    const { exercise } = await import("./phase4-browser.mjs");
    await exercise(
      { base, cookieJars, mode },
      async function teachingWorkshop({ open }) {
        const button = (p, name) =>
          p.getByRole("button", { name, exact: true });
        const show = async (p, name) =>
          p.locator("summary").filter({ hasText: name }).press("Enter");
        const { instructorFilters } = await import("./test-role-ui.mjs");
        await instructorFilters({ open, owner, title });
        const page = await open(owner, "instructor-analytics");
        await page
          .locator("#role-classroom-selection")
          .selectOption({ label: title });
        await show(page, "Teaching assistant ·");
        await button(page, "Generate AI draft").press("Enter");
        const editor = page.getByLabel("Private draft ·");
        await page.waitForFunction(() =>
          [...document.querySelectorAll("textarea")].some((el) =>
            el.value.includes("Review the supplied"),
          ),
        );
        await editor.fill("Use substitution to check each solution.");
        await button(page, "Save private draft").press("Enter");
        await page.getByText("Private draft saved.").waitFor();
        await checkLayout(
          page,
          "assistant-draft",
          button(page, "Publish reviewed draft to class"),
        );
        await button(page, "Publish reviewed draft to class").press("Enter");
        await page.getByText("Published to class announcements.").waitFor();
        const student = await open(author, "student-assignments");
        await student
          .getByLabel("Search assignments", { exact: true })
          .fill(title);
        await student
          .locator("article[data-assignment-id]")
          .filter({ hasText: title })
          .getByRole("button", { name: /Open assignment|Review/ })
          .first()
          .press("Enter");
        await student
          .getByRole("navigation", { name: "Student classroom sections" })
          .getByRole("button", { name: /Announcements/ })
          .press("Enter");
        await student
          .getByText("Use substitution to check each solution.")
          .first()
          .waitFor();
        await show(student, "Anonymous class questions");
        await student
          .getByLabel("Your anonymous question")
          .fill("When should we simplify?");
        await checkLayout(
          student,
          "class-questions",
          button(student, "Submit question"),
        );
        await button(student, "Submit question").press("Enter");
        await student.getByText("Sent for review.").waitFor();
        const moderator = await open(owner, "instructor-messages");
        await moderator
          .locator("#role-classroom-selection")
          .selectOption({ label: title });
        await show(moderator, "Anonymous class questions");
        await checkLayout(
          moderator,
          "class-moderation",
          button(moderator, "Approve question"),
        );
        await button(moderator, "Approve question").press("Enter");
        await moderator.getByText("Review saved.").waitFor();
      },
    );
  }
}
