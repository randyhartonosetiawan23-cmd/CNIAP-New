#!/bin/bash
# generate-release-notes.sh
# Automatically generate release notes from Git history

set -e

VERSION=${1:-""}
PREVIOUS_TAG=${2:-""}

if [ -z "$VERSION" ]; then
    echo "Usage: ./generate-release-notes.sh <version> [previous_tag]"
    echo "Example: ./generate-release-notes.sh v2.2.1 v2.3.0"
    exit 1
fi

# If no previous tag specified, use the latest tag
if [ -z "$PREVIOUS_TAG" ]; then
    PREVIOUS_TAG=$(git describe --tags --abbrev=0 2>/dev/null || echo "")
fi

echo "Generating release notes for $VERSION..."
echo "Previous version: ${PREVIOUS_TAG:-'(initial release)'}"
echo ""

# Output file
OUTPUT="RELEASE_NOTES_${VERSION}.md"

# Header
cat > "$OUTPUT" << EOF
# Release Notes - $VERSION

**Release Date**: $(date +%Y-%m-%d)  
**Previous Version**: ${PREVIOUS_TAG:-N/A}

---

## Summary

<!-- Brief summary of this release -->

EOF

# Features (feat: commits)
echo "## ✨ New Features" >> "$OUTPUT"
echo "" >> "$OUTPUT"
if [ -n "$PREVIOUS_TAG" ]; then
    git log $PREVIOUS_TAG..HEAD --pretty=format:"- %s (%h)" --grep="^feat:" --grep="^feature:" >> "$OUTPUT" 2>/dev/null || echo "- No new features" >> "$OUTPUT"
else
    git log --pretty=format:"- %s (%h)" --grep="^feat:" --grep="^feature:" >> "$OUTPUT" 2>/dev/null || echo "- No new features" >> "$OUTPUT"
fi
echo "" >> "$OUTPUT"
echo "" >> "$OUTPUT"

# Bug Fixes (fix: commits)
echo "## 🐛 Bug Fixes" >> "$OUTPUT"
echo "" >> "$OUTPUT"
if [ -n "$PREVIOUS_TAG" ]; then
    git log $PREVIOUS_TAG..HEAD --pretty=format:"- %s (%h)" --grep="^fix:" >> "$OUTPUT" 2>/dev/null || echo "- No bug fixes" >> "$OUTPUT"
else
    git log --pretty=format:"- %s (%h)" --grep="^fix:" >> "$OUTPUT" 2>/dev/null || echo "- No bug fixes" >> "$OUTPUT"
fi
echo "" >> "$OUTPUT"
echo "" >> "$OUTPUT"

# Documentation (docs: commits)
echo "## 📚 Documentation" >> "$OUTPUT"
echo "" >> "$OUTPUT"
if [ -n "$PREVIOUS_TAG" ]; then
    git log $PREVIOUS_TAG..HEAD --pretty=format:"- %s (%h)" --grep="^docs:" >> "$OUTPUT" 2>/dev/null || echo "- No documentation updates" >> "$OUTPUT"
else
    git log --pretty=format:"- %s (%h)" --grep="^docs:" >> "$OUTPUT" 2>/dev/null || echo "- No documentation updates" >> "$OUTPUT"
fi
echo "" >> "$OUTPUT"
echo "" >> "$OUTPUT"

# Performance (perf: commits)
echo "## ⚡ Performance Improvements" >> "$OUTPUT"
echo "" >> "$OUTPUT"
if [ -n "$PREVIOUS_TAG" ]; then
    git log $PREVIOUS_TAG..HEAD --pretty=format:"- %s (%h)" --grep="^perf:" >> "$OUTPUT" 2>/dev/null || echo "- No performance improvements" >> "$OUTPUT"
else
    git log --pretty=format:"- %s (%h)" --grep="^perf:" >> "$OUTPUT" 2>/dev/null || echo "- No performance improvements" >> "$OUTPUT"
fi
echo "" >> "$OUTPUT"
echo "" >> "$OUTPUT"

# Security (security: commits)
echo "## 🔒 Security" >> "$OUTPUT"
echo "" >> "$OUTPUT"
if [ -n "$PREVIOUS_TAG" ]; then
    git log $PREVIOUS_TAG..HEAD --pretty=format:"- %s (%h)" --grep="^security:" --grep="^sec:" >> "$OUTPUT" 2>/dev/null || echo "- No security updates" >> "$OUTPUT"
else
    git log --pretty=format:"- %s (%h)" --grep="^security:" --grep="^sec:" >> "$OUTPUT" 2>/dev/null || echo "- No security updates" >> "$OUTPUT"
fi
echo "" >> "$OUTPUT"
echo "" >> "$OUTPUT"

# Breaking Changes
echo "## ⚠️ Breaking Changes" >> "$OUTPUT"
echo "" >> "$OUTPUT"
if [ -n "$PREVIOUS_TAG" ]; then
    git log $PREVIOUS_TAG..HEAD --pretty=format:"%B" | grep -i "BREAKING CHANGE" || echo "- No breaking changes" >> "$OUTPUT"
else
    git log --pretty=format:"%B" | grep -i "BREAKING CHANGE" || echo "- No breaking changes" >> "$OUTPUT"
fi
echo "" >> "$OUTPUT"
echo "" >> "$OUTPUT"

# Statistics
echo "## 📊 Statistics" >> "$OUTPUT"
echo "" >> "$OUTPUT"
if [ -n "$PREVIOUS_TAG" ]; then
    COMMITS=$(git rev-list $PREVIOUS_TAG..HEAD --count)
    FILES=$(git diff $PREVIOUS_TAG..HEAD --name-only | wc -l)
    INSERTIONS=$(git diff $PREVIOUS_TAG..HEAD --shortstat | grep -oP '\d+(?= insertion)')
    DELETIONS=$(git diff $PREVIOUS_TAG..HEAD --shortstat | grep -oP '\d+(?= deletion)')
else
    COMMITS=$(git rev-list HEAD --count)
    FILES=$(git ls-files | wc -l)
    INSERTIONS="N/A"
    DELETIONS="N/A"
fi

cat >> "$OUTPUT" << EOF
- **Commits**: $COMMITS
- **Files Changed**: $FILES
- **Lines Added**: ${INSERTIONS:-0}
- **Lines Removed**: ${DELETIONS:-0}

EOF

# Contributors
echo "## 👥 Contributors" >> "$OUTPUT"
echo "" >> "$OUTPUT"
if [ -n "$PREVIOUS_TAG" ]; then
    git log $PREVIOUS_TAG..HEAD --pretty=format:"- %an" | sort -u >> "$OUTPUT"
else
    git log --pretty=format:"- %an" | sort -u >> "$OUTPUT"
fi
echo "" >> "$OUTPUT"
echo "" >> "$OUTPUT"

# Footer
cat >> "$OUTPUT" << EOF
---

## Installation

\`\`\`bash
# Docker Compose
git checkout $VERSION
docker-compose -f deployment/docker-compose.prod.yml up -d

# Or pull from registry
docker pull cniap/backend:$VERSION
docker pull cniap/frontend:$VERSION
\`\`\`

## Upgrade Guide

See [UPGRADE.md](./UPGRADE.md) for detailed upgrade instructions.

## Known Issues

<!-- List any known issues or limitations -->

---

**Full Changelog**: https://github.com/randyhartonosetiawan23-cmd/CNIAP/compare/${PREVIOUS_TAG}...$VERSION
EOF

echo "✅ Release notes generated: $OUTPUT"
echo ""
echo "Preview:"
echo "========================================"
head -n 50 "$OUTPUT"
echo "========================================"
echo ""
echo "Edit $OUTPUT and commit to repository"
