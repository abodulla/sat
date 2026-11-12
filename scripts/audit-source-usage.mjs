/**
 * Conservative advisory source audit.
 * Finds TS/TSX files with no direct static imports in project source.
 * Do not automatically delete reported files; dynamic references may exist.
 */
import { readdir, readFile } from "node:fs/promises";
import { dirname, extname, join, relative, resolve } from "node:path";

const root = process.cwd();
const roots = ["app", "components", "features", "lib", "scripts", "test"];
const readable = new Set([".ts", ".tsx", ".js", ".mjs", ".css", ".json"]);
const candidates = new Set([".ts", ".tsx"]);
const paths = [];

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (readable.has(extname(file))) paths.push(resolve(file));
  }
}
await Promise.all(roots.map(dir => walk(join(root, dir))));
const known = new Set(paths);
const incoming = new Map(paths.map(path => [path, new Set()]));

function lookup(current, specifier) {
  let base;
  if (specifier.startsWith("@/")) base = resolve(root, specifier.slice(2));
  else if (specifier.startsWith(".")) base = resolve(dirname(current), specifier);
  else return null;
  const options = [base, ...[...readable].map(ext => base + ext)];
  for (const ext of readable) options.push(join(base, "index" + ext));
  return options.find(path => known.has(path)) ?? null;
}
for (const file of paths) {
  const content = await readFile(file, "utf8");
  const pattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s*)(["'])([^"'\n]+)\1/g;
  for (const match of content.matchAll(pattern)) {
    const target = lookup(file, match[2]);
    if (target && target !== file) incoming.get(target).add(file);
  }
}

const results = paths.filter(file =>
  candidates.has(extname(file)) &&
  !relative(root,file).startsWith("app/") &&
  !relative(root,file).startsWith("test/") &&
  !relative(root,file).startsWith("scripts/") &&
  (incoming.get(file)?.size ?? 0) === 0
).map(file=>relative(root,file).replaceAll("\\","/")).sort();

console.log("Source usage audit (advisory; no files deleted):");
for(const file of results) console.log("  no incoming import:",file);
console.log("Review",results.length,"candidates before removal.");
