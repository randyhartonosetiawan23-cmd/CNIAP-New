#!/usr/bin/env python3
"""
OpenAPI Contract Test — CNIAP Enterprise
========================================
Validates that every `apiFetch(...)` call in the frontend source has a
matching path in the backend's OpenAPI specification.

Usage:
    # Against live running backend:
    python scripts/check_api_contract.py

    # Against a saved spec file:
    python scripts/check_api_contract.py --spec path/to/openapi.json

    # Verbose mode (show all matched paths too):
    python scripts/check_api_contract.py --verbose

Exit codes:
    0  All frontend calls have matching OpenAPI paths
    1  One or more frontend calls are not found in OpenAPI spec

Best-practice notes:
- Integrate in CI: `python scripts/check_api_contract.py` as a step after
  backend starts (use `--spec` with a committed snapshot for offline runs).
- Add to Makefile: `make contract-test`
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.request
from pathlib import Path

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

FRONTEND_SRC = Path(__file__).parents[1] / "frontend" / "src"
BACKEND_OPENAPI_URL = "http://localhost:8000/api/v1/openapi.json"

# File extensions to scan
SCAN_EXTENSIONS = {".ts", ".tsx"}

# Known-future endpoints: planned but not yet implemented in backend.
# These are excluded from failure reporting.
# Document WHY each is here so they don't stay here forever.
KNOWN_FUTURE_ENDPOINTS: set[str] = {
    # IPAM domain — planned for v2.4 milestone
    "/api/v1/ipam/allocations/{param}",
    "/api/v1/ipam/stats",
    "/api/v1/ipam/subnets/{param}/allocate",
    "/api/v1/ipam/subnets/{param}/allocations",
    "/api/v1/ipam/subnets/{param}/ips",
    # Metrics domain — planned for ML phase 2
    "/api/v1/metrics/devices/{param}",
    "/api/v1/metrics/peak-speeds",
    # Organization hierarchy analytics — pending LDAP integration
    "/api/v1/organization/departments/{param}",
    # Anomaly trend analytics — pending AI phase 2
    "/api/v1/analytics/anomaly/trend",
    # Monitoring engines stats — pending Rust/Go metrics aggregation
    "/api/v1/monitoring/engines/stats",
    # Hotspot aggregate stats — dashboard widget, pending hotspot phase 2
    "/api/v1/hotspot/stats",
    # Topology discovered-device CRUD — planned for NDP/SNMP auto-provisioning phase
    "/api/v1/topology/devices",
    "/api/v1/topology/devices/{param}",
    "/api/v1/topology/devices/{param}/promote",
}

# Regex: capture path string from apiFetch("...") or apiFetch(`...`)
# Handles single-quote, double-quote, and template-literal paths
_APIFETCH_PATTERN = re.compile(
    r"""apiFetch\s*[<(][^)]*?\(?\s*(?:[<\w\[\],\s|]+>)?\s*\(?\s*[`'"]"""
    r"""([^`'"]+)[`'"]""",
    re.MULTILINE,
)
# Simpler fallback pattern for straight string args
_APIFETCH_SIMPLE = re.compile(
    r"""apiFetch\s*(?:<[^>]*>)?\s*\(\s*[`'"]([^`'"]+)[`'"]""",
    re.MULTILINE,
)

# Characters that indicate a partial/dynamic expression inside a template literal
_PARTIAL_TEMPLATE = re.compile(r"\$\{[^}]*$")  # unclosed ${


def extract_frontend_paths(src_dir: Path) -> list[tuple[str, str, str]]:
    """
    Scan frontend source for apiFetch calls.

    Returns:
        List of (file_path, raw_path, normalized_openapi_path) tuples.
    """
    results: list[tuple[str, str, str]] = []

    for file in src_dir.rglob("*"):
        if file.suffix not in SCAN_EXTENSIONS:
            continue
        if "__pycache__" in file.parts or "node_modules" in file.parts:
            continue

        text = file.read_text(encoding="utf-8", errors="ignore")

        for match in _APIFETCH_SIMPLE.finditer(text):
            raw = match.group(1).strip()

            # Skip commented lines (rough heuristic)
            line_start = text.rfind("\n", 0, match.start()) + 1
            line = text[line_start : match.start()]
            if line.lstrip().startswith("//") or line.lstrip().startswith("*"):
                continue

            # Skip partial template literals (broken/complex expressions)
            if _PARTIAL_TEMPLATE.search(raw):
                continue

            # Skip paths that are just plain query strings or empty
            if not raw.startswith("/"):
                continue

            normalized = normalize_path(raw)
            if normalized:
                results.append((str(file.relative_to(src_dir.parent)), raw, normalized))

    return results


def normalize_path(raw: str) -> str:
    """
    Convert a frontend apiFetch path to an OpenAPI-compatible backend path.

    Rules:
        1. Strip query parameters (OpenAPI paths don't include them)
        2. Replace JS template-literal variables ${...} with OpenAPI {param}
        3. Strip the /api/v1 double-prefix if caller accidentally included it
        4. For paths WITHOUT the /api/v1 prefix, prepend /api/v1
        5. Strip trailing slashes
    """
    # Replace JS template vars: ${variable} → {param}
    path = re.sub(r"\$\{[^}]+\}", "{param}", raw)

    # Strip query string (everything after ?)
    path = path.split("?")[0]

    # Remove trailing slash
    path = path.rstrip("/")

    # Must start with /
    if not path.startswith("/"):
        return ""

    # Filter out malformed paths: {param} immediately after a non-/ char
    # These are partial template literals like `/exams${query ?`  → `/exams{param}`
    if re.search(r"[^/]\{param\}", path):
        return ""

    # If already has /api/v1 as prefix, leave as-is
    if path.startswith("/api/v1"):
        return path

    # Otherwise prepend /api/v1 (the API_URL base in apiFetch)
    return f"/api/v1{path}"


def fetch_openapi_spec(url: str) -> dict:
    """Download OpenAPI JSON spec from backend."""
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:  # noqa: S310
            return json.loads(resp.read())
    except Exception as exc:
        print(f"[ERROR] Could not fetch OpenAPI spec from {url}: {exc}", file=sys.stderr)
        print(
            "       Ensure backend is running, or use --spec <file> for offline mode.",
            file=sys.stderr,
        )
        sys.exit(2)


def load_openapi_spec_file(path: str) -> dict:
    """Load OpenAPI spec from a local JSON file."""
    try:
        return json.loads(Path(path).read_text())
    except Exception as exc:
        print(f"[ERROR] Could not read spec file {path}: {exc}", file=sys.stderr)
        sys.exit(2)


def build_openapi_path_set(spec: dict) -> set[str]:
    """
    Extract all paths from OpenAPI spec.

    Normalizes trailing slashes so /users/ and /users both match.
    OpenAPI paths use {param} notation.
    """
    paths = set()
    for p in spec.get("paths", {}).keys():
        paths.add(p.rstrip("/"))   # Normalize: strip trailing slash
    return paths


def _path_to_regex(path: str) -> str:
    """
    Convert an OpenAPI-style path (with {param}) to a Python regex string.
    Does NOT use re.escape to preserve the {param} → [^/]+ substitution.
    """
    # Escape regex special chars except for / and {}
    # Replace each segment individually
    parts = []
    for segment in re.split(r"(\{[^}]+\})", path):
        if segment.startswith("{") and segment.endswith("}"):
            parts.append("[^/]+")
        else:
            parts.append(re.escape(segment))
    return "".join(parts)


def path_matches(frontend_path: str, openapi_paths: set[str]) -> bool:
    """
    Check if frontend_path matches any OpenAPI path.

    Strategy:
        1. Exact match
        2. Regex match: convert {param} segments on both sides to [^/]+ patterns
    """
    # Exact match
    if frontend_path in openapi_paths:
        return True

    # Convert frontend {param} tokens to regex
    frontend_regex = _path_to_regex(frontend_path)

    for op_path in openapi_paths:
        # Convert OpenAPI {param_name} tokens to regex
        op_regex = _path_to_regex(op_path)

        # Try both directions: frontend matches openapi pattern, or openapi matches frontend pattern
        if re.fullmatch(op_regex, frontend_path) or re.fullmatch(
            frontend_regex, op_path
        ):
            return True

    return False


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Check that all frontend apiFetch calls exist in the OpenAPI spec."
    )
    parser.add_argument(
        "--spec",
        metavar="PATH",
        help="Path to a local openapi.json file (skips live backend fetch)",
    )
    parser.add_argument(
        "--backend-url",
        default=BACKEND_OPENAPI_URL,
        metavar="URL",
        help=f"Backend OpenAPI URL (default: {BACKEND_OPENAPI_URL}). "
             f"The backend exposes this at /api/v1/openapi.json",
    )
    parser.add_argument(
        "--verbose", "-v", action="store_true", help="Show matched paths as well"
    )
    parser.add_argument(
        "--json-output", action="store_true", help="Output results as JSON"
    )
    args = parser.parse_args()

    # ---- Load spec ----
    if args.spec:
        spec = load_openapi_spec_file(args.spec)
    else:
        print(f"[INFO] Fetching OpenAPI spec from {args.backend_url} ...")
        spec = fetch_openapi_spec(args.backend_url)

    openapi_paths = build_openapi_path_set(spec)
    print(f"[INFO] OpenAPI spec has {len(openapi_paths)} paths.")

    # ---- Extract frontend calls ----
    frontend_calls = extract_frontend_paths(FRONTEND_SRC)
    print(f"[INFO] Found {len(frontend_calls)} apiFetch calls in frontend source.")

    # ---- Deduplicate by normalized path ----
    seen: dict[str, str] = {}  # normalized_path → first file
    for file, raw, normalized in frontend_calls:
        if normalized not in seen:
            seen[normalized] = file

    # ---- Match ----
    matched: list[tuple[str, str, str]] = []
    missing: list[tuple[str, str, str]] = []
    known_future: list[tuple[str, str, str]] = []

    for normalized, file in sorted(seen.items()):
        # Check against known-future allowlist
        if normalized in KNOWN_FUTURE_ENDPOINTS:
            known_future.append((normalized, file, "⏳"))
            continue

        if path_matches(normalized, openapi_paths):
            matched.append((normalized, file, "✅"))
        else:
            missing.append((normalized, file, "❌"))

    # ---- Report ----
    if args.json_output:
        output = {
            "total_frontend_paths": len(seen),
            "openapi_path_count": len(openapi_paths),
            "matched": [{"path": p, "file": f} for p, f, _ in matched],
            "missing": [{"path": p, "file": f} for p, f, _ in missing],
            "known_future": [{"path": p, "file": f} for p, f, _ in known_future],
            "pass": len(missing) == 0,
        }
        print(json.dumps(output, indent=2))
    else:
        if args.verbose and matched:
            print("\n✅ MATCHED paths:")
            for path, file, _ in matched:
                print(f"   {path:<60}  {file}")

        if known_future and args.verbose:
            print(f"\n⏳ KNOWN-FUTURE paths ({len(known_future)} planned, excluded from failure):")
            for path, file, _ in known_future:
                print(f"   {path:<60}  {file}")

        if missing:
            print(f"\n❌ MISSING from OpenAPI spec ({len(missing)} path(s)):")
            print(f"   {'Path':<60}  First seen in")
            print("   " + "-" * 95)
            for path, file, _ in missing:
                print(f"   {path:<60}  {file}")
            print(
                f"\n[FAIL] {len(missing)} frontend API call(s) have no matching backend route.\n"
                "       Add the missing endpoints to the backend or fix the frontend paths.\n"
                f"       ({len(known_future)} additional paths are tracked in KNOWN_FUTURE_ENDPOINTS)"
            )
        else:
            known_note = f" ({len(known_future)} planned endpoints excluded)" if known_future else ""
            print(f"\n[PASS] All {len(matched)} frontend API paths are in the OpenAPI spec. ✅{known_note}")

    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
