// A branch switch can leave node_modules behind the application manifest.
// Resolve the packages without running them or modifying the developer's files.
import manifest from "../package.json" with { type: "json" };

const missing = Object.keys(manifest.dependencies).filter((name) => {
  try {
    import.meta.resolve(name);
    return false;
  } catch (error) {
    if (error.code === "ERR_MODULE_NOT_FOUND") return true;
    throw error;
  }
});

if (missing.length) {
  const bun = process.env.npm_config_user_agent?.startsWith("bun/");
  const install = bun ? "bun install --frozen-lockfile" : "npm ci";
  const start = bun ? "bun run dev" : "npm run dev";
  console.error(`Missing SAT Studio packages: ${missing.join(", ")}.`);
  console.error(`Run ${install} in this folder, then ${start}.`);
  process.exitCode = 1;
}
