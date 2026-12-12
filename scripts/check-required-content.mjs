// Content-loss guard.
//
// Master once lost source files because merges resolved with `ours`. This guard
// fails when a critical module that the app and tests depend on is missing or
// empty in the checked-out tree. Add a path here when a new critical module
// lands; remove a path only together with a deliberate deletion.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = join(root, "scripts", "required-content.json");

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const paths = manifest.required;
if (!Array.isArray(paths) || paths.length === 0) {
  console.error("required-content.json must list at least one path.");
  process.exit(1);
}

const problems = [];
for (const relativePath of paths) {
  if (typeof relativePath !== "string" || !relativePath.trim()) {
    problems.push("empty path in manifest");
    continue;
  }
  const absolutePath = join(root, relativePath);
  if (!existsSync(absolutePath)) {
    problems.push(`${relativePath}: missing`);
    continue;
  }
  if (!statSync(absolutePath).isFile()) {
    problems.push(`${relativePath}: not a file`);
    continue;
  }
  if (readFileSync(absolutePath, "utf8").trim() === "") {
    problems.push(`${relativePath}: empty`);
  }
}

if (problems.length) {
  console.error("Required project content is missing or empty:");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error("Restore the file, or remove it from scripts/required-content.json on purpose.");
  process.exit(1);
}

console.log(`Content guard passed: ${paths.length} required files present.`);
