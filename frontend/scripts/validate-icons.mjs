import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");
const sourceRoot = path.join(projectRoot, "src");
const aliasModulePath = path.join(sourceRoot, "lib", "icons", "lucide-react.ts");

const sourceFiles = walk(sourceRoot).filter((filePath) => /\.(ts|tsx)$/.test(filePath));
const importedIcons = new Set();

for (const filePath of sourceFiles) {
  const source = fs.readFileSync(filePath, "utf8");
  const importMatches = source.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']lucide-react["']/g);
  for (const match of importMatches) {
    const block = match[1];
    for (const rawPart of block.split(",")) {
      const part = rawPart.trim();
      if (!part) continue;
      const withoutType = part.startsWith("type ") ? part.slice(5).trim() : part;
      const exportName = withoutType.includes(" as ")
        ? withoutType.split(" as ")[0].trim()
        : withoutType;
      if (/^[A-Z][A-Za-z0-9]*$/.test(exportName)) {
        importedIcons.add(exportName);
      }
    }
  }
}

const aliasSource = fs.readFileSync(aliasModulePath, "utf8");
const exportedIcons = new Set();
for (const match of aliasSource.matchAll(/\bas\s+([A-Z][A-Za-z0-9]*)\b/g)) {
  exportedIcons.add(match[1]);
}

const missing = [...importedIcons].filter((name) => !exportedIcons.has(name)).sort();

if (missing.length > 0) {
  console.error("Missing lucide-react compatibility exports:\n" + missing.map((name) => `- ${name}`).join("\n"));
  process.exit(1);
}

const lucideDependency = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"))
  .dependencies?.["lucide-react"];

if (lucideDependency) {
  console.error("lucide-react is still declared as a frontend dependency.");
  process.exit(1);
}

console.info(`Validated ${importedIcons.size} lucide-react imports against Tabler compatibility exports.`);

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