#!/usr/bin/env node

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Recognize React Router links, breadcrumb links, and navigation callbacks during route auditing.
// REASON  : Valid reachable pages were reported as orphaned because only literal href attributes and router methods were scanned.
// IMPACT  : Frontend structure-audit reachability classification; runtime routing is unchanged.
// REF     : UI-AUDIT-ORPHAN-ROUTES-2026-09-16

import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const srcDir = path.join(root, "src");
const appDir = path.join(srcDir, "app");
const strictMode = process.argv.includes("--strict");

const governancePath = path.join(srcDir, "config", "route-governance.json");
const governance = JSON.parse(fs.readFileSync(governancePath, "utf8"));

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else {
      files.push(full);
    }
  }
  return files;
}

function toRoute(pageFile) {
  const rel = path.relative(appDir, pageFile).replace(/\\/g, "/");
  const noFile = rel.replace(/(^|\/)page\.tsx$/, "");
  const parts = noFile.split("/").filter(Boolean).filter((seg) => !(seg.startsWith("(") && seg.endsWith(")")));
  if (parts.length === 0) return "/";
  return `/${parts.join("/")}`;
}

function isPublicRoute(route) {
  return governance.publicRoutes.includes(route) || governance.publicPrefixes.some((prefix) => route.startsWith(prefix));
}

const pageFiles = walk(appDir).filter((f) => f.endsWith("/page.tsx") || f.endsWith("\\page.tsx"));
const routes = pageFiles.map((file) => {
  const content = fs.readFileSync(file, "utf8");
  return { file, route: toRoute(file), content };
});

const staticRoutes = routes.filter((r) => !r.route.includes("[")).map((r) => r.route);

const navConfig = fs.readFileSync(path.join(srcDir, "config", "navigation.ts"), "utf8");
const navRoutes = [...navConfig.matchAll(/path:\s*"([^"]+)"/g)].map((m) => m[1]);

const allSourceFiles = walk(srcDir).filter((f) => /\.(ts|tsx)$/.test(f));
const linkedRoutes = new Set();

for (const file of allSourceFiles) {
  if (/\.test\.(ts|tsx)$/.test(file)) continue;
  const text = fs.readFileSync(file, "utf8");

  for (const m of text.matchAll(/\b(?:href|to)\s*=\s*["'](\/[^"'#?]+)["']/g)) linkedRoutes.add(m[1]);
  for (const m of text.matchAll(/\bhref\s*:\s*["'](\/[^"'#?]+)["']/g)) linkedRoutes.add(m[1]);

  for (const m of text.matchAll(/\b[A-Za-z_$][\w$]*\.(?:push|replace)\(\s*["'`](\/[^"'`?#]+)["'`]/g)) {
    linkedRoutes.add(m[1]);
  }
  for (const m of text.matchAll(/\b(?:navigate|onNavigate)(?:\?\.)?\(\s*["'`](\/[^"'`?#]+)["'`]/g)) {
    linkedRoutes.add(m[1]);
  }
}

function normalizeLinkedRoute(route) {
  let normalized = route;
  if (normalized.startsWith("/cniap/")) {
    normalized = normalized.slice(6);
  }
  normalized = normalized.replace(/\$\{[^}]+\}/g, "[dynamic]");
  normalized = normalized.replace(/\/+/g, "/");
  if (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

const dynamicNormalizedRoutes = routes.map((r) => r.route.replace(/\[[^/]+\]/g, "[dynamic]"));
const linkedNormalized = [...linkedRoutes].map(normalizeLinkedRoute);

const deadNavRoutes = navRoutes.filter((route) => !staticRoutes.includes(route));
const deadLinkedRoutes = linkedNormalized.filter(
  (route) =>
    !staticRoutes.includes(route) &&
    !dynamicNormalizedRoutes.includes(route) &&
    !governance.deadLinkAllowlist.includes(route) &&
    !route.startsWith("/api") &&
    !/^\/\d+$/.test(route)
);

const reachable = new Set([
  ...navRoutes.map(normalizeLinkedRoute),
  ...linkedNormalized,
  ...governance.publicRoutes,
  ...governance.routeAllowlistWithoutDirectNav,
]);
const orphanRoutes = staticRoutes.filter(
  (route) => !reachable.has(route) && !governance.routeAllowlistWithoutDirectNav.includes(route)
);

const structuralViolations = routes.filter((item) => {
  if (item.route.includes("[")) return false;
  if (isPublicRoute(item.route)) return false;
  if (governance.structureExemptions.includes(item.route)) return false;
  const hasContainer = item.content.includes("PageContainer");
  const hasHeader = item.content.includes("PageHeader");
  return !(hasContainer && hasHeader);
});

const placeholderPatterns = [
  /TODO|FIXME|XXX/g
];

const placeholderFindings = [];
for (const file of allSourceFiles) {
  const text = fs.readFileSync(file, "utf8");
  const rel = path.relative(root, file).replace(/\\/g, "/");
  for (const pattern of placeholderPatterns) {
    if (pattern.test(text)) {
      placeholderFindings.push(rel);
      break;
    }
  }
}

const reportLines = [];
reportLines.push("# Frontend Structure & Integration Audit (Phase 2)");
reportLines.push("");
reportLines.push(`Date: ${new Date().toISOString().slice(0, 10)}`);
reportLines.push(`Scope: route integrity, navigation coverage, structural consistency, placeholder hygiene`);
reportLines.push("");
reportLines.push("## Summary");
reportLines.push("");
reportLines.push(`- Total pages: ${routes.length}`);
reportLines.push(`- Static routes: ${staticRoutes.length}`);
reportLines.push(`- Navigation routes: ${navRoutes.length}`);
reportLines.push(`- Dead navigation routes: ${deadNavRoutes.length}`);
reportLines.push(`- Dead linked routes: ${deadLinkedRoutes.length}`);
reportLines.push(`- Orphan routes: ${orphanRoutes.length}`);
reportLines.push(`- Structural violations: ${structuralViolations.length}`);
reportLines.push(`- Placeholder findings: ${placeholderFindings.length}`);
reportLines.push("");

function appendList(title, values) {
  reportLines.push(`## ${title}`);
  reportLines.push("");
  if (values.length === 0) {
    reportLines.push("- None");
  } else {
    for (const value of values) reportLines.push(`- ${value}`);
  }
  reportLines.push("");
}

appendList("Dead Navigation Routes", deadNavRoutes);
appendList("Dead Linked Routes", deadLinkedRoutes);
appendList("Orphan Static Routes", orphanRoutes);
appendList(
  "Structural Violations (Missing PageContainer and/or PageHeader)",
  structuralViolations.map((v) => `${v.route} :: ${path.relative(root, v.file).replace(/\\/g, "/")}`)
);
appendList("Potential Placeholder Artifacts", placeholderFindings);

// [2026-05-13] Antigravity
// CHANGE  : Routed structure auditor output directly into Obsidian vault SSOT.
// REASON  : Eliminate local audit directory creation and maintain rigid Single Source of Truth architecture.
// IMPACT  : audit:structure script output
const outDir = path.join(root, "..", "obsidian", "04-Frontend-Internal");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "STRUCTURE_INTEGRATION_AUDIT.md");
fs.writeFileSync(outFile, reportLines.join("\n"), "utf8");

const failCount = deadNavRoutes.length + deadLinkedRoutes.length + orphanRoutes.length + structuralViolations.length;
console.info(`Audit report generated: ${path.relative(path.join(root, ".."), outFile)}`);
console.info(`Issues counted: ${failCount}`);

if (strictMode && failCount > 0) {
  process.exit(1);
}
