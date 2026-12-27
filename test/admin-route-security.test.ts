import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const root = process.cwd();
const adminApiRoot = join(root, "app", "api", "admin");

async function collectRoutes(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectRoutes(path);
    return entry.isFile() && entry.name === "route.ts" ? [path] : [];
  }));
  return nested.flat();
}

test("every admin API handler authenticates and enforces the admin role", async () => {
  const routes = (await collectRoutes(adminApiRoot)).sort();
  assert.equal(routes.length, 26, "Review this test when admin API routes are added or removed.");

  for (const path of routes) {
    const source = await readFile(path, "utf8");
    const handlers = [...source.matchAll(
      /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g,
    )];

    assert.ok(handlers.length > 0, relative(root, path) + " must export a supported route handler.");

    for (let index = 0; index < handlers.length; index += 1) {
      const start = handlers[index].index ?? 0;
      const end = handlers[index + 1]?.index ?? source.length;
      const handler = source.slice(start, end);
      const method = handlers[index][1];
      const name = relative(root, path) + " " + method;

      if (path.startsWith(join(adminApiRoot, "commercial") + "/")) {
        assert.match(handler, /commercialRequest\(\s*request,\s*\{[^}]*admin:\s*true/, name);
        if (method !== "GET") assert.match(handler, /write:\s*true/, name);
        continue;
      }

      assert.match(handler, /await\s+loggedInAccount\s*\(/, name + " must resolve the authenticated account.");
      assert.match(handler, /\.role\s*!==?\s*["']admin["']/, name + " must reject non-admin roles.");

      if (method !== "GET") {
        assert.match(
          handler,
          /if\s*\(\s*!sameOrigin\s*\(\s*req\s*\)\s*\)/,
          name + " must reject cross-origin state-changing requests before processing the body.",
        );
        const originCheck = handler.indexOf("sameOrigin(req)");
        const authentication = handler.indexOf("await loggedInAccount()");
        assert.ok(
          originCheck >= 0 && (authentication < 0 || originCheck < authentication),
          name + " must validate request origin before processing the mutation.",
        );
      }
    }
  }
});

test("admin privilege-management endpoints retain primary-admin checks", async () => {
  for (const path of [
    join(adminApiRoot, "access-requests", "route.ts"),
    join(adminApiRoot, "users", "route.ts"),
  ]) {
    const source = await readFile(path, "utf8");
    assert.match(source, /isPrimaryAdminId/, relative(root, path) + " must preserve primary-admin authorization.");
  }
});

test("commercial admin adapter verifies current account, role, context and mutation origin", async () => {
  const source = await readFile(join(root, "lib", "server", "entitlements", "http.ts"), "utf8");
  assert.match(source, /await loggedInAccount\(\)/);
  assert.match(source, /options\.admin && account\.role !== "admin"/);
  assert.match(source, /options\.write && !sameOrigin\(request\)/);
  assert.match(source, /expected !== account\.id/);
});

test("Administrator tools are searchable only in the Administrator workspace",async()=>{
  const {searchNavigation}=await import("../features/studio/navigation.ts");
  for(const [query,id] of [
    ["response library","admin-security"],
    ["compare explanations","admin-analytics"],
    ["demand forecast","admin-billing"],
    ["family pricing","admin-billing"],
    ["rollback rehearsal","admin-backups"],
    ["corrective actions","admin-integrations"],
    ["service status","admin-integrations"],
  ]){
    assert.equal(searchNavigation(query,"admin")[0]?.id,id);
    for(const role of ["student","instructor","center","parent"] as const)
      assert.ok(!searchNavigation(query,role).some(item=>item.id===id));
  }
});
