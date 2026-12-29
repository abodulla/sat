import { guideDestination, HELP_ACTIONS, searchHelpTopics } from "../features/help/helpContent.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  NAVIGATION_GROUPS,
  NAVIGATION_ITEMS,
  PAGE_LABELS,
  navigationForRole,
  searchNavigation,
  mayOpenPage,
  workspacePageFromUrl,
  workspaceTitle,
} from "../features/studio/navigation.ts";

test("navigation has unique routes, grouped labels and destination titles", () => {
  const ids = NAVIGATION_ITEMS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(
    NAVIGATION_GROUPS.every((group) => group.label && group.items.length > 0),
  );
  assert.ok(
    NAVIGATION_ITEMS.every(
      (item) => PAGE_LABELS[item.id] && item.label && item.icon,
    ),
  );
});

test("independent role dashboards use SAT-only menus", () => {
  const ids = (role: "student" | "instructor" | "admin") =>
    navigationForRole(role, "sat").flatMap((g) => g.items.map((i) => i.id));
  assert.ok(ids("student").includes("practice"));
  assert.ok(ids("student").includes("exams"));
  assert.ok(ids("student").includes("question-bank"));
  assert.ok(ids("student").includes("classrooms"));
  assert.ok(ids("student").includes("mistakes"));
  assert.ok(ids("student").includes("student-assignments"));
  assert.ok(ids("student").includes("student-teachers"));
  assert.ok(ids("student").includes("student-messages"));
  assert.ok(ids("student").includes("student-notifications"));
  assert.ok(ids("student").includes("student-parent-access"));
  assert.equal(new Set(ids("student")).size, ids("student").length);

  assert.deepEqual(
    navigationForRole("student").map((group) => group.label),
    ["LEARNING", "MY PROGRESS", "MY CLASSROOM", "PERSONAL"],
  );
  const studentGroups = navigationForRole("student");
  const groupFor = (id: string) =>
    studentGroups.find((group) => group.items.some((item) => item.id === id))
      ?.label;
  assert.equal(groupFor("exams"), "LEARNING");
  assert.equal(groupFor("practice"), "LEARNING");
  assert.equal(groupFor("question-bank"), "LEARNING");
  assert.equal(groupFor("mistakes"), "MY PROGRESS");
  assert.equal(groupFor("student-assignments"), "MY CLASSROOM");
  assert.equal(groupFor("insights"), "MY PROGRESS");
  assert.ok(!ids("student").some((id: string) => id === "calculator"));
  assert.ok(
    !ids("student").some((id) =>
      ["choose-exam", "est-i", "act", "admin-users"].includes(id),
    ),
  );

  assert.deepEqual(ids("admin"), [
    "dashboard",
    "admin-users",
    "admin-roles",
    "admin-approvals",
    "admin-centers",
    "admin-classrooms",
    "admin-content",
    "admin-security",
    "admin-activity",
    "admin-database",
    "admin-backups",
    "admin-analytics",
    "admin-integrations",
    "admin-billing",
    "settings",
  ]);

  assert.deepEqual(ids("instructor"), [
    "dashboard",
    "classrooms",
    "instructor-students",
    "instructor-assignments",
    "instructor-question-bank",
    "instructor-lessons",
    "instructor-gradebook",
    "instructor-feedback",
    "instructor-analytics",
    "instructor-calendar",
    "instructor-messages",
    "instructor-centers",
    "settings",
  ]);
  assert.deepEqual(
    navigationForRole("instructor").map((group) => group.label),
    [
      "WORKSPACE",
      "TEACHING",
      "INSIGHTS & GRADING",
      "COMMUNICATION & SCHEDULE",
      "ACCOUNT",
    ],
  );
  const instructorGroupFor = (id: string) =>
    navigationForRole("instructor").find((group) =>
      group.items.some((item) => item.id === id),
    )?.label;
  assert.equal(instructorGroupFor("instructor-assignments"), "TEACHING");
  assert.equal(
    instructorGroupFor("instructor-gradebook"),
    "INSIGHTS & GRADING",
  );
  assert.equal(instructorGroupFor("instructor-feedback"), "INSIGHTS & GRADING");
  assert.equal(instructorGroupFor("instructor-lessons"), "TEACHING");
  assert.ok(!ids("instructor").includes("practice"));
  assert.ok(
    !NAVIGATION_ITEMS.some(
      (item) => item.label.includes("EST") || item.label.includes("ACT"),
    ),
  );
});

test("parent and center navigation remains isolated and useful", () => {
  const pages = (role: "parent" | "center") =>
    navigationForRole(role).flatMap((group) =>
      group.items.map((item) => item.id),
    );
  assert.deepEqual(pages("parent"), [
    "dashboard",
    "parent-children",
    "parent-progress",
    "parent-calendar",
    "parent-assignments",
    "parent-notifications",
    "billing",
    "settings",
  ]);
  assert.deepEqual(pages("center"), [
    "dashboard",
    "center-instructors",
    "center-students",
    "center-classrooms",
    "center-performance",
    "center-calendar",
    "center-reports",
    "center-notifications",
    "settings",
  ]);
  for (const role of ["parent", "center"] as const) {
    assert.equal(mayOpenPage(role, "practice"), false);
    assert.equal(mayOpenPage(role, "admin-users"), false);
    assert.equal(mayOpenPage(role, "instructor-assignments"), false);
    assert.equal(mayOpenPage(role, "settings"), true);
  }
  assert.equal(mayOpenPage("student", "student-parent-access"), true);
  assert.equal(mayOpenPage("instructor", "instructor-centers"), true);
});

test("command palette filters labels and aliases predictably", () => {
  assert.ok(!searchNavigation("math").map((item): string => item.id).includes("calculator"));
  assert.ok(searchNavigation("graphing calculator").some(item => item.id === "methodology"));
  assert.ok(searchNavigation("grammar").some((item) => item.id === "concepts"));
  assert.ok(searchNavigation("EXAMS").some((item) => item.id === "exams"));
  assert.ok(
    searchNavigation("school").some((item) => item.id === "classrooms") ===
      false,
  );
  assert.equal(searchNavigation("something-never-matching").length, 0);
  for (const role of ["student", "instructor", "parent", "center", "admin"] as const) {
    assert.equal(mayOpenPage(role, "help"), true);
    const allowed = navigationForRole(role).flatMap(group => group.items.map(item => item.id));
    assert.deepEqual(searchNavigation("", role).map(item => item.id), [...allowed, "help"]);
    for (const action of HELP_ACTIONS[role]) {
      assert.ok(allowed.includes(action.page), action.label);
      assert.equal(mayOpenPage(role, action.page), true);
    }
    assert.deepEqual(searchNavigation("help & guides", role).map((item) => item.id), ["help"]);
    assert.ok(searchNavigation("", role).every(({ id }) => mayOpenPage(role, id)));
  }
  assert.equal(
    searchNavigation("").length,
    navigationForRole("student", "sat").flatMap((g) => g.items).length + 1,
  );
});

test("page search handles punctuation, wording and role-specific billing", () => {
  assert.deepEqual(searchNavigation("planner study").map(item => item.id), ["plan"]);
  assert.equal(searchNavigation("mistake to mastery")[0].id, "mistakes");
  assert.equal(searchNavigation("plans and gifts", "parent")[0].id, "billing");
  assert.deepEqual(searchNavigation("plans and gifts", "student"), []);
  assert.deepEqual(searchNavigation("staff approvals", "parent"), []);
  assert.deepEqual(searchNavigation("???", "admin"), []);
});

test("account roles cannot navigate to other roles' operation screens", () => {
  const instructorPages = [
    "instructor-students",
    "instructor-assignments",
    "instructor-question-bank",
    "instructor-gradebook",
    "instructor-analytics",
    "instructor-calendar",
    "instructor-feedback",
    "instructor-lessons",
  ] as const;
  const adminPages = [
    "admin-users",
    "admin-roles",
    "admin-approvals",
    "admin-activity",
    "admin-security",
    "admin-content",
    "admin-database",
  ] as const;
  for (const page of instructorPages) {
    assert.equal(mayOpenPage("instructor", page), true);
    assert.equal(mayOpenPage("admin", page), false);
    assert.equal(mayOpenPage("student", page), false);
  }
  for (const page of adminPages) {
    assert.equal(mayOpenPage("admin", page), true);
    assert.equal(mayOpenPage("instructor", page), false);
    assert.equal(mayOpenPage("student", page), false);
  }
  assert.equal(mayOpenPage("student", "student-assignments"), true);
  assert.equal(mayOpenPage("instructor", "student-assignments"), false);
  assert.equal(mayOpenPage("admin", "student-assignments"), false);
});


test("every instructor-only destination is exclusive to instructor accounts", () => {
  const roles = ["student", "instructor", "parent", "center", "admin"] as const;
  const instructorOnlyPages = navigationForRole("instructor")
    .flatMap((group) => group.items.map((item) => item.id))
    .filter((page) => page.startsWith("instructor-"));

  assert.equal(instructorOnlyPages.length, 10);
  for (const page of instructorOnlyPages) {
    assert.equal(mayOpenPage("instructor", page), true, `Instructor must access ${page}`);
    for (const role of roles) {
      if (role === "instructor") continue;
      assert.equal(mayOpenPage(role, page), false, `${role} must not access ${page}`);
      assert.equal(
        navigationForRole(role).some((group) =>
          group.items.some((item) => item.id === page),
        ),
        false,
        `${page} must not appear in the ${role} navigation`,
      );
    }
  }
});

test("student navigation destinations follow the exact role navigation contract", () => {
  const roles = ["student", "instructor", "parent", "center", "admin"] as const;
  const studentPages = navigationForRole("student").flatMap((group) =>
    group.items.map((item) => item.id),
  );

  assert.ok(studentPages.length > 0);
  for (const page of studentPages) {
    for (const role of roles) {
      const expected = navigationForRole(role).some((group) =>
        group.items.some((item) => item.id === page),
      );
      assert.equal(
        mayOpenPage(role, page),
        expected,
        `${role} route access for ${page} must match its navigation contract`,
      );
    }
  }
});

test("student-only utility destinations remain available without appearing in navigation", () => {
  for (const page of ["add-test", "daily"] as const) {
    assert.equal(mayOpenPage("student", page), true);
    for (const role of ["instructor", "parent", "center", "admin"] as const) {
      assert.equal(mayOpenPage(role, page), false);
    }
  }
});


test("every administrator-only destination is exclusive to administrator accounts", () => {
  const roles = ["student", "instructor", "parent", "center", "admin"] as const;
  const adminOnlyPages = navigationForRole("admin")
    .flatMap((group) => group.items.map((item) => item.id))
    .filter((page) => page.startsWith("admin-"));

  assert.equal(adminOnlyPages.length, 13);
  for (const page of adminOnlyPages) {
    assert.equal(mayOpenPage("admin", page), true, `Administrator must access ${page}`);
    for (const role of roles) {
      if (role === "admin") continue;
      assert.equal(mayOpenPage(role, page), false, `${role} must not access ${page}`);
      assert.equal(
        navigationForRole(role).some((group) =>
          group.items.some((item) => item.id === page),
        ),
        false,
        `${page} must not appear in the ${role} navigation`,
      );
    }
  }
});


test("workspace URLs respect account roles and explicit views override payment returns", () => {
  const read = (query: string, role: Parameters<typeof workspacePageFromUrl>[1]) =>
    workspacePageFromUrl(new URLSearchParams(query), role);
  assert.equal(read("view=daily", "student"), "daily");
  assert.equal(read("view=help", "center"), "help");
  assert.equal(read("view=constructor", "admin"), "dashboard");
  assert.equal(read("view=admin-users", "parent"), "dashboard");
  assert.equal(mayOpenPage(null, "help"), false);
  const order = "billingOrder=sat_" + "a".repeat(40);
  assert.equal(read(order, "parent"), "billing");
  assert.equal(read(order, "student"), "billing");
  assert.equal(read(order, "instructor"), "dashboard");
  assert.equal(read(order + "&view=dashboard", "student"), "dashboard");
});

test("English search preserves all five role menus and access boundaries", () => {
  for (const role of ["student","parent","instructor","center","admin"] as const) {
    for (const item of searchNavigation("",role)) {
      assert.equal(workspaceTitle(role, "sat", item.id), item.label);
      assert.ok(searchNavigation(item.label,role).some(found=>found.id===item.id));
    }
    assert.equal(searchNavigation("desmos",role).some(item=>item.id==="methodology"),role==="student");
  }
});

test("page search finds account help and only authorized study shortcuts", () => {
  for (const role of ["student", "instructor", "parent", "center", "admin"] as const) {
    for (const query of ["password reset", "sign-in", "email verification"]) {
      assert.deepEqual(searchNavigation(query, role).map(item => item.id), ["help"]);
    }
    for (const [query, page] of [
      ["diagnostic", "practice"],
      ["export JSON", "settings"],
      ["assignment sharing", "student-parent-access"],
    ]) {
      assert.deepEqual(searchNavigation(query, role).map(item => item.id), role === "student" ? [page] : []);
    }
  }
});

test("page search puts titles before aliases and routes staff requests by role", () => {
  assert.equal(searchNavigation("plans", "student")[0].id, "billing");
  assert.equal(searchNavigation("questions", "student")[0].id, "bookmarks");
  assert.equal(searchNavigation("resume exam", "student")[0].id, "exams");
  assert.equal(searchNavigation("snapshots", "student")[0].id, "settings");
  for (const role of ["student", "instructor", "parent", "center", "admin"] as const) {
    const requests = searchNavigation("staff access", role).map(item => item.id);
    assert.deepEqual(requests, role === "admin" ? ["admin-approvals"]
      : role === "student" || role === "instructor" ? ["settings"] : []);
    assert.equal(searchNavigation("display name", role)[0]?.id, "settings");
    assert.equal(searchNavigation("payment history", role)[0]?.id,
      role === "parent" || role === "student" ? "billing" : undefined);
  }
});

test("linked guides follow the current menu, including role restrictions on shared pages", () => {
  for (const role of ["student", "instructor", "parent", "center", "admin"] as const) {
    const pages = new Map(navigationForRole(role).flatMap(group =>
      group.items.map(item => [item.id, item.label] as const)));
    const linked = (query: string) =>
      searchHelpTopics(query, guide => Boolean(guideDestination(guide, role, pages)))
        .flatMap(topic => topic.guides);
    assert.equal(linked("email change code").length, 1);
    assert.equal(linked("daily snapshot").length > 0, role === "student");
    assert.equal(linked("gift recipient").length > 0, role === "parent");
    assert.equal(linked("join a classroom").some(guide => guide.destination === "classrooms"), role === "student");
    for (const guide of linked("")) {
      assert.ok(guide.destination && mayOpenPage(role, guide.destination));
      assert.equal(guideDestination(guide, null, pages), undefined);
    }
    for (const word of ["change email", "change password"]) {
      assert.deepEqual(searchNavigation(word, role).map(item => item.id), ["settings"]);
    }
    for (const word of ["support requests", "report a problem", "academic correction"]) {
      assert.equal(searchNavigation(word, role)[0]?.id, "help");
    }
  }
});

test("reporting, meeting, booking and permission guides lead to the right role's page", () => {
  const cases = [
    ["student", "office hours", "student-teachers"],
    ["student", "set expiry", "student-parent-access"],
    ["instructor", "guardian meeting", "instructor-calendar"],
    ["parent", "book family meeting", "parent-calendar"],
    ["center", "reserve room", "center-calendar"],
    ["admin", "actor reference", "admin-activity"],
    ["admin", "daily activity", "admin-analytics"],
    ["center", "classroom report csv", "center-reports"],
    ["parent", "download progress report", "parent-progress"],
    ["instructor", "filtered gradebook", "instructor-gradebook"],
  ] as const;
  for (const [role, query, destination] of cases) {
    const pages = new Map(navigationForRole(role).flatMap(group =>
      group.items.map(item => [item.id, item.label] as const)));
    const guides = searchHelpTopics(query, guide => Boolean(guideDestination(guide, role, pages)))
      .flatMap(topic => topic.guides);
    assert.deepEqual(guides.map(guide => guide.destination), [destination], query);
    assert.equal(searchNavigation(query === "set expiry" ? "guardian expiry" : query, role)[0]?.id, destination);
    for (const other of ["student", "parent", "instructor", "admin", "center"] as const) {
      if (other !== role) assert.equal(mayOpenPage(other, destination), false);
    }
  }
});

test("academic guides and page search agree for each authorized workspace", () => {
  const cases = [
    ["student", "answer dispute", "mistakes"],
    ["student", "weekly practice recap", "insights"],
    ["student", "monthly report approval", "student-parent-access"],
    ["instructor", "classroom answer dispute", "instructor-feedback"],
    ["instructor", "reteaching outcomes", "instructor-analytics"],
    ["parent", "monthly report inbox", "parent-progress"],
    ["center", "compare academic periods", "center-reports"],
    ["admin", "grade revision", "admin-security"],
    ["admin", "learning outcomes", "admin-analytics"],
    ["admin", "owner briefing", "dashboard"],
  ] as const;
  for (const [role, query, destination] of cases) {
    const pages = new Map(navigationForRole(role).flatMap(group =>
      group.items.map(item => [item.id, item.label] as const)));
    const guides = searchHelpTopics(query, guide => Boolean(guideDestination(guide, role, pages)))
      .flatMap(topic => topic.guides);
    assert.equal(guides[0]?.destination, destination, query);
    assert.equal(searchNavigation(query, role)[0]?.id, destination, query);
    assert.equal(guideDestination(guides[0], null, pages), undefined);
    assert.equal(guideDestination(guides[0], role, new Map()), undefined);
    if (destination === "dashboard") {
      for (const other of ["student", "instructor", "parent", "center"] as const) {
        assert.equal(guideDestination(guides[0], other, pages), undefined);
        assert.deepEqual(searchNavigation(query, other), []);
      }
    }
  }
});

test("page names precede keyword matches without hiding related destinations", () => {
  const questions = searchNavigation("question", "student").map(item => item.id);
  assert.deepEqual(questions, ["question-bank", "bookmarks", "exams"]);
  assert.equal(searchNavigation("practice", "student")[0].id, "practice");
  assert.equal(searchNavigation("assignment", "student")[0].id, "student-assignments");
  assert.equal(searchNavigation("attendance", "center")[0].id, "center-classrooms");
  for (const role of ["student", "parent", "instructor", "center", "admin"] as const) {
    const refunds = searchNavigation("refund", role).map(item => item.id);
    assert.deepEqual(refunds, role === "admin" ? ["admin-billing"] :
      role === "parent" || role === "student" ? ["billing"] : []);
  }
});

test("Help puts a direct task first and page search respects the role", () => {
  const cases = [
    ["student", "reminder completing", "plan", "skill difficulty", "question-bank"],
    ["instructor", "work overdue", "instructor-analytics", "overdue work", "instructor-analytics"],
    ["parent", "without deadlines", "parent-assignments", "due by", "parent-assignments"],
    ["center", "attendance correct", "center-classrooms", "attendance correction", "center-classrooms"],
    ["admin", "find account email", "admin-users", "find user email", "admin-users"],
  ] as const;
  for (const [role, query, destination, shortcut, page] of cases) {
    const first = searchHelpTopics(query)[0].guides[0];
    assert.equal(first.destination, destination, query);
    assert.equal(searchNavigation(shortcut, role)[0]?.id, page, shortcut);
    for (const [other] of cases) {
      const menu = new Map(navigationForRole(other).flatMap(group =>
        group.items.map(item => [item.id, item.label] as const)));
      assert.equal(guideDestination(first, other, menu)?.id, other === role ? destination : undefined);
    }
  }
  assert.match(searchHelpTopics("assignment")[0].guides[0].question, /assignment/i);
  assert.match(searchHelpTopics("attendance")[0].guides[0].question, /attendance/i);
});
