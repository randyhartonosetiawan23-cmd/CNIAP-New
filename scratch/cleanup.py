#!/usr/bin/env python3
"""CNIAP Frontend - Next.js to Vite migration cleanup"""
import os
import json
import subprocess

BASE = "/home/ict-sysadmin/cniap-project/frontend"
SRC = BASE + "/src"

def run(cmd):
    result = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return result.stdout.strip()

def remove_file(path):
    if os.path.exists(path):
        os.remove(path)
        print("  REMOVED: " + path)
    else:
        print("  SKIP (not found): " + path)

def patch_file(path, find_str, replace_str):
    if not os.path.exists(path):
        print("  SKIP (not found): " + path)
        return
    with open(path, 'r') as f:
        content = f.read()
    if find_str not in content:
        print("  SKIP (pattern not found): " + path)
        return
    content = content.replace(find_str, replace_str)
    with open(path, 'w') as f:
        f.write(content)
    print("  PATCHED: " + path)

print("=" * 60)
print("CNIAP Frontend - Migration Cleanup")
print("=" * 60)

# 1. Remove dead Next.js API files
print("\n[1] Removing dead Next.js API files...")
remove_file(SRC + "/app/layout.tsx")
remove_file(SRC + "/app/apple-icon.tsx")
remove_file(SRC + "/app/icon.tsx")
remove_file(SRC + "/app/manifest.ts")
remove_file(SRC + "/app/compiled-globals.css")

# 2. Fix vite.config.ts - disable sourcemap for production
print("\n[2] Fixing vite.config.ts...")
patch_file(BASE + "/vite.config.ts", "sourcemap: true", "sourcemap: false")

# 3. Clean package.json - remove dead PostCSS scripts
print("\n[3] Cleaning package.json...")
with open(BASE + "/package.json", 'r') as f:
    pkg = json.load(f)

scripts_to_remove = ["dev:css", "build:css"]
removed_scripts = []
for s in scripts_to_remove:
    if s in pkg.get("scripts", {}):
        del pkg["scripts"][s]
        removed_scripts.append(s)

if removed_scripts:
    print("  Removed scripts: " + ", ".join(removed_scripts))

deps_to_remove = ["postcss-cli"]
removed_deps = []
for d in deps_to_remove:
    if d in pkg.get("devDependencies", {}):
        del pkg["devDependencies"][d]
        removed_deps.append(d)

if removed_deps:
    print("  Removed devDependencies: " + ", ".join(removed_deps))

with open(BASE + "/package.json", 'w') as f:
    json.dump(pkg, f, indent=2)
    f.write("\n")
print("  package.json updated")

# 4. Check for remaining Next.js imports
print("\n[4] Scanning for remaining Next.js imports...")
result = run('grep -rn "from .next" ' + SRC + ' --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v "next-compat" | grep -v test/setup')
if result:
    print("  WARNING - Remaining Next.js imports:")
    print(result)
else:
    print("  CLEAN - No remaining Next.js imports")

# 5. Check for broken lazy patterns
print("\n[5] Scanning for broken lazy patterns...")
result = run('grep -rn "then.*=> .*\\." ' + SRC + ' --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v "default" | grep -v "set" | grep -v "get" | grep -v "then(res" | grep -v "then(r " | grep -v "then(data" | grep -v "then((r)" | grep -v "catch" | grep -v "json()"')
if result:
    print("  Check these patterns manually:")
    print(result)
else:
    print("  CLEAN - All lazy patterns look good")

print("\n" + "=" * 60)
print("Cleanup complete!")
print("=" * 60)
