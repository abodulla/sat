import { dynamicWorkspaceEnabled } from "../../lib/domain/workspace-experience.ts";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { readdir } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { LocalFileStore } from "../../lib/server/storage/local-file.ts";
import { issueInvitation } from "../../lib/server/auth/invitations.ts";
import { checkPassword } from "../../lib/server/auth/credentials.ts";
import {
  base,
  checkServer,
  digest,
  read,
  write,
  root,
  storeAt,
  requireDemo,
  info,
} from "./runtime.mjs";

const names = {
  admin: "Leila Osman",
  instructor: "Karim Adel",
  parent: "Maha Hassan",
  center: "Nile Learning Center",
  student: "Nour Hassan",
  learner2: "Omar Farid",
  learner3: "Salma Nabil",
};
const learners = ["student", "learner2", "learner3"];
const roles = Object.keys(names);
const expected = (role) => (learners.includes(role) ? "student" : role);
const credentialPath = (dir) => join(dir, "credentials.json");

const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const midnight = Date.parse(
  clock.format(new Date()).slice(0, 10) + "T00:00:00Z",
);
const day = (delta = 0) =>
  new Date(midnight + delta * 86400000).toISOString().slice(0, 10);
function at(delta, hour, minute = 0) {
  const utc = midnight + delta * 86400000 + (hour * 60 + minute) * 60000;
  const local = clock.format(utc).replace(" ", "T");
  return utc - (Date.parse(local + ":00Z") - utc);
}

function client() {
  const cookies = new Map(),
    users = {};
  async function api(
    role,
    path,
    body,
    method = body === undefined ? "GET" : "POST",
    extraHeaders = {},
  ) {
    const url = new URL(path, base);
    requireDemo(
      url.origin === base && url.pathname.startsWith("/api/"),
      "Demo requests must stay on the local application.",
    );
    const response = await fetch(url, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(120000),
      headers: {
        "Content-Type": "application/json",
        "X-SAT-Request": "1",
        Origin: base,
        ...extraHeaders,
        ...(cookies.has(role)
          ? { Cookie: cookies.get(role), "X-SAT-Account": users[role].id }
          : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const label =
      role + " " + method + " " + url.pathname.replace(/[a-f0-9-]{24,}/g, "id");
    requireDemo(
      response.ok,
      label +
        " returned " +
        response.status +
        (response.status === 429
          ? ". Wait for the local request limit to reset."
          : ". Check the demo setup."),
    );
    const result = await response.json();
    if (path === "/api/auth/logout") cookies.delete(role);
    if (path === "/api/auth/login") {
      const cookie = response.headers
        .getSetCookie()
        .find((value) => value.startsWith("sat_session_next="))
        ?.split(";")[0];
      requireDemo(
        cookie &&
          result.user?.emailVerified &&
          result.user.email === body.email,
        "Expected a verified sign-in with a private session.",
      );
      cookies.set(role, cookie);
      users[role] = result.user;
    }
    return result;
  }
  return { api, users, learners, day, at };
}

export async function verifyLocal(dir, meta) {
  requireDemo(
    (await info(storeAt(dir)))?.isDirectory() &&
      (await info(credentialPath(dir)))?.isFile(),
    "The isolated demo store is incomplete. Restore the prepared snapshot.",
  );
  const store = new LocalFileStore(storeAt(dir)),
    credentials = await read(credentialPath(dir));
  for (const role of roles) {
    const credential = credentials[role];
    const id = await store.get("email:" + digest(credential.email));
    const user = await store.get("user:" + id);
    requireDemo(
      id &&
        id === meta.ids[role] &&
        user?.id === id &&
        user.email === credential.email &&
        user.email.endsWith("@example.test") &&
        user.emailVerifiedAt &&
        !user.emailVerificationRequired &&
        !user.suspended &&
        !user.deletedAt &&
        user.setup?.stage === "complete" &&
        user.role === (role === "admin" ? "student" : expected(role)) &&
        (role !== "center" || user.centerReview?.status === "approved") &&
        (await checkPassword(credential.password, user.passwordHash)),
      "Invalid local " + role + " record. Recover the demo from its snapshot.",
    );
  }
}

export async function register(dir) {
  const credentials = Object.fromEntries(
    roles.map((role) => [
      role,
      {
        email:
          "studio-" +
          role +
          "-" +
          randomBytes(3).toString("hex") +
          "@example.test",
        password: randomBytes(24).toString("base64url"),
      },
    ]),
  );
  await write(credentialPath(dir), credentials);
  const store = new LocalFileStore(storeAt(dir));
  const inbox = join(storeAt(dir), "mail");
  const { api } = client();
  for (const role of roles) {
    const registrationRole = ["center", "parent"].includes(role)
      ? role
      : "student";
    const { email, password } = credentials[role];
    const { token: invitation } = await issueInvitation(
      store,
      email,
      role === "instructor" ? role : registrationRole,
      "local-rehearsal",
    );
    const setup = {
      profile: learners.includes(role)
        ? { country: "EG", grade: "Grade 11" }
        : {},
    };
    if (role === "instructor")
      Object.assign(setup, {
        organization: names.center,
        specialty: "Mathematics and reading",
      });
    if (role === "center") setup.organization = names.center;
    const result = await api(role, "/api/auth/register", {
      name: names[role],
      email,
      password,
      invitation,
      role: registrationRole,
      setup,
      ...(role === "instructor" ? { requestedRole: "instructor" } : {}),
      ...(learners.includes(role)
        ? {
            ...(dynamicWorkspaceEnabled && { workspaceExperience: "dynamic" }),
            studentOnboarding: {
              target: 1480,
              targetDate: day(56),
              weekdayMinutes: [35, 35, 35, 35, 35, 20, 30],
              reportedBaseline: {
                date: day(-49),
                source: "Bluebook practice",
                rw: 610,
                math: 640,
              },
            },
          }
        : {}),
    });
    requireDemo(
      result.verificationRequired && result.emailDelivery === "local-outbox",
      "Email verification must use the local outbox.",
    );
    let message;
    for (let attempt = 0; !message && attempt < 80; attempt++) {
      for (const name of await readdir(inbox).catch(() => [])) {
        if (!name.endsWith(".json")) continue;
        const mail = await read(join(inbox, name));
        if (
          mail.to === email &&
          mail.purpose === "verification" &&
          mail.delivery === "local-outbox"
        )
          message = mail;
      }
      if (!message) await pause(150);
    }
    requireDemo(message, "No verification message in the isolated outbox.");
    const link = new URL(message.text.match(/https?:\/\/[^\s]+/)[0]);
    const token = new URLSearchParams(link.hash.slice(1)).get("token");
    requireDemo(
      link.origin === base && token && !link.searchParams.has("token"),
      "Invalid private verification link.",
    );
    await api(role, "/api/auth/verify-email", { token });
  }
  // Match setup:local-admin: allowlist one verified account UUID on the next
  // process start. No account role, session, or password is written by hand.
  const id = await store.get("email:" + digest(credentials.admin.email));
  const admin = await store.get("user:" + id);
  requireDemo(
    id && admin?.emailVerifiedAt && admin.email === credentials.admin.email,
    "No verified local operator.",
  );
  return id;
}

export async function openAccounts(dir, preparing = false) {
  await checkServer();
  const credentials = await read(credentialPath(dir || root));
  const context = client(),
    { users, api } = context;
  for (const role of roles) {
    await api(role, "/api/auth/login", credentials[role]);
    if (preparing) {
      await api(
        role,
        "/api/auth/setup",
        { stage: "complete", expectedRevision: users[role].setup.revision },
        "PUT",
      );
      if (role === "instructor") {
        const { request } = await api(role, "/api/access-requests");
        await api("admin", "/api/admin/users", {
          email: users.instructor.email,
          targetAccountId: users.instructor.id,
          role: "instructor",
          staffReview: {
            expectedRole: "instructor",
            expectedRequestedAt: request.requestedAt,
            expectedRequestId: request.requestId,
          },
        });
        await api(role, "/api/auth/logout", {});
        await api(role, "/api/auth/login", credentials[role]);
      }
      if (role === "center") {
        const path = "/api/center/review?target=" + users.center.id;
        const original = await api(role, path);
        const pending = await api(role, path, {
          action: "submit",
          expected: original.revision,
          organization: names.center,
          preference: "Afternoons",
          coordinator: "Dina Mansour",
          documentation:
            "Fictional learning center for the local demonstration",
        });
        await api("admin", path, {
          action: "approved",
          expected: pending.revision,
          confirmed: true,
          note: "Reviewed synthetic center documents.",
        });
      }
      if (dynamicWorkspaceEnabled && !learners.includes(role)) {
        const path = "/api/account/role-experience?role=" + role;
        const { workspaceExperience } = await api(role, path);
        if (workspaceExperience !== "dynamic")
          await api(
            role,
            path,
            {
              workspaceExperience: "dynamic",
              expectedWorkspaceExperience: workspaceExperience,
            },
            "PUT",
          );
      }
    }
    const { user } = await api(role, "/api/auth/me");
    requireDemo(
      user?.role === expected(role) &&
        user.emailVerified &&
        user.setup?.stage === "complete",
      "Incomplete role setup for " + role,
    );
    users[role] = user;
  }
  return context;
}

// Verify read-only without creating sessions or consuming the loopback login
// quota. This is a supplement to the browser sign-in rehearsal.
export async function verifyStory(dir, { ids, room, day: preparedDay }) {
  const store = new LocalFileStore(storeAt(dir));
  const group = await store.get("academy-room:" + room);
  const family = await store.get("consent-links:v1:parent:" + ids.student);
  const center = await store.get("consent-links:v1:center:" + ids.instructor);
  const archive = await store.get("workspace:" + ids.student);
  const consent = family?.find(
    (c) => c.actorId === ids.parent && c.status === "approved",
  );
  requireDemo(
    consent?.permissions?.assignments &&
      consent.permissions.scores &&
      center?.some(
        (c) => c.actorId === ids.center && c.status === "approved",
      ) &&
      group?.teacherId === ids.instructor &&
      group.centerManagement?.status === "active" &&
      group.centerManagement.centerId === ids.center &&
      learners.every((role) =>
        group.members.some(
          (m) => m.id === ids[role] && m.centerConsent?.centerId === ids.center,
        ),
      ) &&
      group.assignments.length >= 2 &&
      group.submissions.some(
        (s) => s.studentId === ids.student && s.teacherFeedback,
      ) &&
      group.attendance?.length &&
      group.events?.length &&
      archive?.tests?.length &&
      archive.practices?.length &&
      archive.mockExams?.length,
    "The prepared connections or educational records have changed. Review the demo or restore its snapshot.",
  );
  if (preparedDay !== day())
    console.warn(
      "The demo was prepared on " +
        preparedDay +
        ". Check upcoming lessons and deadlines before presenting.",
    );
}
