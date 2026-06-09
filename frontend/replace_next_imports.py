#!/usr/bin/env python3
"""Batch replace Next.js imports with Vite/React Router equivalents."""
import os
import re
import shutil

BASE = "/home/ict-sysadmin/cniap-project/frontend/src"
BACKUP = "/home/ict-sysadmin/cniap-project/docs/migration/backup-fase4"
os.makedirs(BACKUP, exist_ok=True)

def backup_and_read(filepath):
    rel = os.path.relpath(filepath, BASE)
    bak = os.path.join(BACKUP, rel.replace("../", "__"))
    os.makedirs(os.path.dirname(bak), exist_ok=True)
    shutil.copy2(filepath, bak)
    with open(filepath, "r") as f:
        return f.read()

def write(filepath, content):
    with open(filepath, "w") as f:
        f.write(content)

# Collect all .tsx and .ts files
files = []
for root, dirs, fnames in os.walk(BASE):
    # Skip node_modules (shouldn't exist in src but just in case)
    if "node_modules" in root:
        continue
    for fname in fnames:
        if fname.endswith((".tsx", ".ts")):
            files.append(os.path.join(root, fname))

print(f"Found {len(files)} files in {BASE}")

# ============================================================
# STEP 1: next/navigation → @/lib/next-compat
# ============================================================
print("\n=== STEP 1: next/navigation → next-compat ===")
for fp in files:
    if "test/setup.ts" in fp.replace("\\", "/"):
        continue
    content = backup_and_read(fp)
    old = content
    content = content.replace("from 'next/navigation'", "from '@/lib/next-compat'")
    content = content.replace('from "next/navigation"', 'from "@/lib/next-compat"')
    if content != old:
        write(fp, content)
        rel = os.path.relpath(fp, BASE)
        print(f"  {rel}")

# ============================================================
# STEP 2: next/link → react-router Link (href → to)
# ============================================================
print("\n=== STEP 2: next/link → react-router Link ===")
for fp in files:
    content = backup_and_read(fp)
    old = content
    if "next/link" not in content:
        continue
    # Replace import
    content = content.replace("import Link from 'next/link'", "import { Link } from 'react-router'")
    content = content.replace('import Link from "next/link"', 'import { Link } from "react-router"')
    # Add Link to existing react-router import if needed
    # Rename href → to on Link elements (basic cases)
    if content != old:
        write(fp, content)
        rel = os.path.relpath(fp, BASE)
        print(f"  {rel}")

# ============================================================
# STEP 3: Rename Link href → to
# ============================================================
print("\n=== STEP 3: Link href → to ===")
for fp in files:
    with open(fp, "r") as f:
        content = f.read()
    old = content
    # Match <Link href="..." or <Link href={'...'} etc.
    # Replace href= with to= inside Link elements
    content = re.sub(r'(<Link\s+)(href=)', r'\1to=', content)
    if content != old:
        write(fp, content)

# ============================================================
# STEP 4: next/image → custom Img (simple <img> tag)
# ============================================================
print("\n=== STEP 4: next/image → img tag ===")
for fp in files:
    content = backup_and_read(fp)
    old = content
    if "next/image" not in content:
        continue
    # Remove import
    content = content.replace("import Image from 'next/image'", "")
    content = content.replace('import Image from "next/image"', "")
    # Remove ImageResponse from next/og (handled below separately)
    content = content.replace("import { ImageResponse } from 'next/og'", "")
    content = content.replace('import { ImageResponse } from "next/og"', "")
    # Replace <Image ... /> with <img ... />
    # This is tricky since Image has different props
    # We'll do a basic conversion - the files will need manual review
    content = re.sub(r'<Image\s+', '<img ', content)
    content = re.sub(r'</Image>', '', content)
    # Remove next-specific Image props (fill, priority, quality, sizes, etc.)
    # These cause issues in <img> but won't error, just need review
    if content != old:
        write(fp, content)
        rel = os.path.relpath(fp, BASE)
        print(f"  {rel}")

# ============================================================
# STEP 5: next/dynamic → react lazy
# ============================================================
print("\n=== STEP 5: next/dynamic → react lazy ===")
for fp in files:
    content = backup_and_read(fp)
    old = content
    if "next/dynamic" not in content:
        continue
    # Replace import
    content = content.replace("import dynamic from 'next/dynamic'", "import { lazy as dynamic } from 'react'")
    content = content.replace('import dynamic from "next/dynamic"', 'import { lazy as dynamic } from "react"')
    # Remove ssr: false / loading options from dynamic() calls
    # dynamic(() => import(...), { ssr: false }) → dynamic(() => import(...))
    content = re.sub(r'(dynamic\s*\([^,]+),\s*\{[^}]*\}\s*\)', r'\1)', content)
    if content != old:
        write(fp, content)
        rel = os.path.relpath(fp, BASE)
        print(f"  {rel}")

# ============================================================
# STEP 6: next/font/google → remove (handled via CSS)
# ============================================================
print("\n=== STEP 6: next/font/google → CSS fallback ===")
font_files = []
for fp in files:
    content = backup_and_read(fp)
    old = content
    if "next/font/google" not in content:
        continue
    # Remove font import
    content = re.sub(r"import\s+\{[^}]*\}\s+from\s+['\"]next/font/google['\"]\s*", "", content)
    # Remove font variable assignments like: `const inter = Inter({ subsets: ['latin'] })`
    content = re.sub(r"const\s+\w+\s*=\s*\w+\(\s*\{[^}]*\}\s*\)\s*;?\s*", "", content)
    if content != old:
        write(fp, content)
        font_files.append(fp)
        rel = os.path.relpath(fp, BASE)
        print(f"  {rel}")

# ============================================================
# STEP 7: Handle app/page.tsx redirect() special case
# ============================================================
print("\n=== STEP 7: redirect() in page.tsx ===")
page_tsx = os.path.join(BASE, "app/page.tsx")
if os.path.exists(page_tsx):
    content = backup_and_read(page_tsx)
    if "redirect" in content:
        # Replace redirect('/login') with <Navigate to="/login" replace />
        import re
        # Remove redirect from import
        content = content.replace("import { redirect } from '@/lib/next-compat'", "import { Navigate } from 'react-router'")
        # Replace redirect('/login') with return <Navigate to="/login" replace />
        content = re.sub(
            r'redirect\(([^)]+)\);?\s*',
            r'return <Navigate to=\1 replace />;',
            content
        )
        # Also handle the function signature - it needs to return JSX now
        # export default function Home() { → export default function Home() {
        # (no change needed, the redirect() call is replaced with return statement)
        write(page_tsx, content)
        print(f"  src/app/page.tsx")

# ============================================================
# SUMMARY
# ============================================================
print("\n=== SUMMARY ===")
for step in range(1, 8):
    pass
print("\nDone. Backups saved to", BACKUP)
