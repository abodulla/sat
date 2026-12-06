import assert from "node:assert/strict";

export async function testProfileIntegration({
  request,
  values,
  storagePrefix,
}) {
  await request("/api/account/profile", { user: "guest", status: 401 });
  await request("/api/account/profile", {
    method: "PUT",
    user: "guest",
    body: { name: "No Account", expectedName: "No Account" },
    status: 401,
  });
  for (const user of ["student", "teacher", "parent", "center", "admin"]) {
    const original = (await request("/api/account/profile", { user })).user;
    const key = storagePrefix + "user:" + original.id;
    const storedBefore = JSON.parse(values.get(key));
    const name = `Profile fixture ${user}`;
    const body = { name, expectedName: original.name };
    await request("/api/account/profile", {
      method: "PUT",
      user,
      body,
      requestOrigin: "https://attacker.example",
      status: 403,
    });
    await request("/api/account/profile", {
      method: "PUT",
      user,
      body: { ...body, role: "admin" },
      status: 400,
    });
    const saved = await request("/api/account/profile", {
      method: "PUT",
      user,
      body,
    });
    assert.equal(saved.user.name, name);
    assert.equal(saved.user.role, original.role);
    assert.equal(saved.user.id, original.id);
    assert.equal(
      (await request("/api/auth/me", { user })).user.name,
      name,
      "Account rename persists beyond the settings view.",
    );
    assert.equal(
      (await request("/api/account/profile", { method: "PUT", user, body }))
        .user.name,
      name,
      "A lost successful rename response is safely retryable.",
    );
    await request("/api/account/profile", {
      method: "PUT",
      user,
      body: { name: "Stale competing rename", expectedName: original.name },
      status: 409,
    });
    const storedAfter = JSON.parse(values.get(key));
    assert.deepEqual(
      { ...storedAfter, name: storedBefore.name },
      storedBefore,
      "Renaming preserves passwords, verification, roles and session security fields.",
    );
    assert.equal("passwordHash" in saved.user, false);
    await request("/api/account/profile", {
      method: "PUT",
      user,
      body: { name: original.name, expectedName: name },
    });
  }
  console.log(
    "PASS: all-role account name editing, session persistence, stale-write protection and unchanged account security fields.",
  );
}
