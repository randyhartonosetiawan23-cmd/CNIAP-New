#!/bin/bash
# bump-version.sh
# Semantic version bumping script

set -e

CURRENT_VERSION=$(grep -oP '(?<=Version-)[0-9]+\.[0-9]+\.[0-9]+' README.md | head -1 || echo "2.3.0")
BUMP_TYPE=${1:-patch}

echo "Current version: $CURRENT_VERSION"

# Parse version
IFS='.' read -r MAJOR MINOR PATCH <<< "$CURRENT_VERSION"

# Bump version based on type
case $BUMP_TYPE in
    major)
        MAJOR=$((MAJOR + 1))
        MINOR=0
        PATCH=0
        ;;
    minor)
        MINOR=$((MINOR + 1))
        PATCH=0
        ;;
    patch)
        PATCH=$((PATCH + 1))
        ;;
    *)
        echo "Usage: ./bump-version.sh [major|minor|patch]"
        echo "Example: ./bump-version.sh minor"
        exit 1
        ;;
esac

NEW_VERSION="$MAJOR.$MINOR.$PATCH"
echo "New version: $NEW_VERSION"

# Update files
echo "Updating version in files..."

# README.md
if [ -f README.md ]; then
    sed -i "s/Version-[0-9]\+\.[0-9]\+\.[0-9]\+/Version-$NEW_VERSION/g" README.md
    sed -i "s/v[0-9]\+\.[0-9]\+\.[0-9]\+/v$NEW_VERSION/g" README.md
    echo "✓ Updated README.md"
fi

# backend/pyproject.toml
if [ -f backend/pyproject.toml ]; then
    sed -i "s/^version = \"[0-9]\+\.[0-9]\+\.[0-9]\+\"/version = \"$NEW_VERSION\"/" backend/pyproject.toml
    echo "✓ Updated backend/pyproject.toml"
fi

# frontend/package.json
if [ -f frontend/package.json ]; then
    sed -i "s/\"version\": \"[0-9]\+\.[0-9]\+\.[0-9]\+\"/\"version\": \"$NEW_VERSION\"/" frontend/package.json
    echo "✓ Updated frontend/package.json"
fi

# rust_engine/Cargo.toml
if [ -f rust_engine/Cargo.toml ]; then
    sed -i "s/^version = \"[0-9]\+\.[0-9]\+\.[0-9]\+\"/version = \"$NEW_VERSION\"/" rust_engine/Cargo.toml
    echo "✓ Updated rust_engine/Cargo.toml"
fi

# go_engine/go.mod (if versioned)
# Note: Go modules typically don't have version in go.mod

# Create git commit
echo ""
echo "Creating git commit..."
git add README.md backend/pyproject.toml frontend/package.json rust_engine/Cargo.toml
git commit -m "chore: bump version to $NEW_VERSION" || echo "No changes to commit"

# Create git tag
echo "Creating git tag v$NEW_VERSION..."
git tag -a "v$NEW_VERSION" -m "Release v$NEW_VERSION"

echo ""
echo "✅ Version bumped to $NEW_VERSION"
echo ""
echo "Next steps:"
echo "1. Review changes: git show"
echo "2. Generate release notes: ./scripts/generate-release-notes.sh v$NEW_VERSION"
echo "3. Push changes: git push origin staging --tags"
echo "4. Create GitHub release"
