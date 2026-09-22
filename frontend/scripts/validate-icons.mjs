// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Validate the application icon registry and reject retired icon package boundaries.
// REASON  : The previous validator allowed source imports to bypass the application-owned icon registries.
// IMPACT  : Frontend dependency and source-boundary validation only; runtime behavior is unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");
const sourceRoot = path.join(projectRoot, "src");
const forbiddenImport = /from\s*["']lucide-react["']/;
const forbiddenDirectCarbonImport = /from\s*["']@carbon\/icons-react["']/;
const forbiddenLegacyType = /\bLucide(?:Icon|Props)\b/;
const carbonRegistryFile = path.join(sourceRoot, "lib", "icons", "carbon.ts");
const sourceFiles = walk(sourceRoot).filter((filePath) => /\.(ts|tsx)$/.test(filePath));
const violations = [];

for (const filePath of sourceFiles) {
  const source = fs.readFileSync(filePath, "utf8");
  if (forbiddenImport.test(source)) violations.push(`${relative(filePath)}: retired icon import`);
  if (forbiddenLegacyType.test(source)) violations.push(`${relative(filePath)}: retired icon type`);
  if (filePath !== carbonRegistryFile && forbiddenDirectCarbonImport.test(source)) {
    violations.push(`${relative(filePath)}: direct Carbon icon import`);
  }
}

const packageJson = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"));
if (packageJson.dependencies?.["lucide-react"] || packageJson.devDependencies?.["lucide-react"]) {
  violations.push("package.json: retired icon dependency");
}

const lockfile = fs.readFileSync(path.join(projectRoot, "pnpm-lock.yaml"), "utf8");
if (/(^|\n)\s*lucide-react(?:@|:)/.test(lockfile)) {
  violations.push("pnpm-lock.yaml: retired icon package entry");
}

if (fs.existsSync(path.join(sourceRoot, "lib", "icons", "lucide-react.ts"))) {
  violations.push("src/lib/icons/lucide-react.ts: retired compatibility module");
}
if (!fs.existsSync(carbonRegistryFile)) {
  violations.push("src/lib/icons/carbon.ts: missing Carbon icon registry");
}

if (violations.length > 0) {
  console.error(`Icon registry validation failed:\n${violations.map((violation) => `- ${violation}`).join("\n")}`);
  process.exit(1);
}

console.info(`Validated ${sourceFiles.length} source files against the application icon registry.`);

function relative(filePath) {
  return path.relative(projectRoot, filePath).replaceAll(path.sep, "/");
}

function walk(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const absolutePath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next-local" || entry.name === ".next" || entry.name === "coverage") {
        continue;
      }
      results.push(...walk(absolutePath));
      continue;
    }
    results.push(absolutePath);
  }
  return results;
}
