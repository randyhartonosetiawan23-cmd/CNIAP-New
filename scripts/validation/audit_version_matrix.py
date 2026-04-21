#!/usr/bin/env python3
"""Generate version and compatibility matrix for polyglot audit."""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
import tomllib


@dataclass
class Finding:
    severity: str
    message: str


def parse_version_tuple(version: str) -> tuple[int, ...]:
    numbers = re.findall(r"\d+", version)
    return tuple(int(x) for x in numbers)


def compare_tuples(a: tuple[int, ...], b: tuple[int, ...]) -> int:
    max_len = max(len(a), len(b))
    a_pad = a + (0,) * (max_len - len(a))
    b_pad = b + (0,) * (max_len - len(b))
    if a_pad < b_pad:
        return -1
    if a_pad > b_pad:
        return 1
    return 0


def satisfies_requires_python(version: str, spec: str) -> bool:
    current = parse_version_tuple(version)
    clauses = [c.strip() for c in spec.split(",") if c.strip()]

    for clause in clauses:
        op = None
        for candidate in (">=", "<=", "==", ">", "<"):
            if clause.startswith(candidate):
                op = candidate
                break

        if not op:
            continue

        target = parse_version_tuple(clause[len(op) :].strip())
        cmp_result = compare_tuples(current, target)

        if op == ">=" and cmp_result < 0:
            return False
        if op == ">" and cmp_result <= 0:
            return False
        if op == "<=" and cmp_result > 0:
            return False
        if op == "<" and cmp_result >= 0:
            return False
        if op == "==" and cmp_result != 0:
            return False

    return True


def parse_ci_env(workflow_file: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    in_env_block = False

    for raw_line in workflow_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.rstrip()

        if not in_env_block and line.strip() == "env:":
            in_env_block = True
            continue

        if in_env_block and re.match(r"^[a-zA-Z0-9_-]+:\s*$", line):
            break

        if not in_env_block:
            continue

        match = re.match(r"^\s{2}([A-Z0-9_]+):\s*(.+?)\s*$", line)
        if not match:
            continue

        key = match.group(1)
        value = match.group(2)
        if "#" in value:
            value = value.split("#", 1)[0].rstrip()
        value = value.strip().strip('"').strip("'")
        env[key] = value

    return env


def parse_readme_versions(readme_file: Path) -> dict[str, str]:
    text = readme_file.read_text(encoding="utf-8")

    patterns = {
        "python": r"Python-([0-9.]+)",
        "rust": r"Rust-([0-9.]+)",
        "go": r"Go-([0-9.]+)",
        "next": r"Next\.js-([0-9.]+)",
        "react": r"React-([0-9.]+)",
        "version_badge": r"Version-([0-9.]+)",
    }

    out: dict[str, str] = {}
    for key, pattern in patterns.items():
        match = re.search(pattern, text)
        if match:
            out[key] = match.group(1)

    return out


def build_report(root_dir: Path) -> tuple[str, list[Finding]]:
    workflow_file = root_dir / ".github/workflows/ci-cd.yml"
    pyproject_file = root_dir / "backend/pyproject.toml"
    package_file = root_dir / "frontend/package.json"
    go_mod_file = root_dir / "go_engine/go.mod"
    cargo_file = root_dir / "rust_engine/Cargo.toml"
    readme_file = root_dir / "README.md"

    ci_env = parse_ci_env(workflow_file)

    pyproject = tomllib.loads(pyproject_file.read_text(encoding="utf-8"))
    requires_python = pyproject.get("project", {}).get("requires-python", "")

    package_json = json.loads(package_file.read_text(encoding="utf-8"))
    next_version = package_json.get("dependencies", {}).get("next", "")
    react_version = package_json.get("dependencies", {}).get("react", "")
    ts_version = package_json.get("devDependencies", {}).get("typescript", "")
    eslint_version = package_json.get("devDependencies", {}).get("eslint", "")

    go_version = ""
    for line in go_mod_file.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if stripped.startswith("go "):
            go_version = stripped.split()[1]
            break

    cargo = tomllib.loads(cargo_file.read_text(encoding="utf-8"))
    rust_edition = str(cargo.get("package", {}).get("edition", ""))

    readme_versions = parse_readme_versions(readme_file)

    findings: list[Finding] = []

    ci_python = ci_env.get("PYTHON_VERSION", "")
    ci_go = ci_env.get("GO_VERSION", "")
    ci_rust = ci_env.get("RUST_VERSION", "")

    if ci_python and requires_python and not satisfies_requires_python(ci_python, requires_python):
        findings.append(
            Finding(
                severity="CRITICAL",
                message=(
                    f"CI Python ({ci_python}) does not satisfy backend requires-python ({requires_python})."
                ),
            ),
        )

    readme_python = readme_versions.get("python", "")
    if ci_python and readme_python and ci_python != readme_python:
        findings.append(
            Finding(
                severity="HIGH",
                message=f"README Python badge ({readme_python}) differs from CI ({ci_python}).",
            ),
        )

    readme_go = readme_versions.get("go", "")
    if ci_go and go_version and ci_go != go_version:
        findings.append(
            Finding(
                severity="HIGH",
                message=f"CI Go ({ci_go}) differs from go.mod ({go_version}).",
            ),
        )

    if readme_go and ci_go and readme_go != ci_go:
        findings.append(
            Finding(
                severity="MEDIUM",
                message=f"README Go badge ({readme_go}) differs from CI ({ci_go}).",
            ),
        )

    readme_rust = readme_versions.get("rust", "")
    if readme_rust and ci_rust and readme_rust != ci_rust:
        findings.append(
            Finding(
                severity="MEDIUM",
                message=f"README Rust badge ({readme_rust}) differs from CI ({ci_rust}).",
            ),
        )

    readme_next = readme_versions.get("next", "")
    if readme_next and next_version and readme_next != next_version:
        findings.append(
            Finding(
                severity="MEDIUM",
                message=f"README Next.js badge ({readme_next}) differs from package.json ({next_version}).",
            ),
        )

    readme_react = readme_versions.get("react", "")
    if readme_react and react_version and readme_react != react_version:
        findings.append(
            Finding(
                severity="MEDIUM",
                message=f"README React badge ({readme_react}) differs from package.json ({react_version}).",
            ),
        )

    report_lines = [
        "# Version Compatibility Matrix",
        "",
        f"- Generated (UTC): {datetime.now(UTC).strftime('%Y-%m-%d %H:%M:%S')}",
        "",
        "## Source Snapshot",
        "",
        "| Source | Python | Node | PNPM | Go | Rust | Next.js | React | TypeScript | ESLint |",
        "|--------|--------|------|------|----|------|---------|-------|------------|--------|",
        (
            f"| CI workflow | {ci_python or '-'} | {ci_env.get('NODE_VERSION', '-') or '-'} | "
            f"{ci_env.get('PNPM_VERSION', '-') or '-'} | {ci_go or '-'} | {ci_rust or '-'} | - | - | - | - |"
        ),
        (
            f"| Backend manifest | {requires_python or '-'} | - | - | - | - | - | - | - | - |"
        ),
        (
            f"| Frontend manifest | - | - | {package_json.get('packageManager', '-') or '-'} | - | - | "
            f"{next_version or '-'} | {react_version or '-'} | {ts_version or '-'} | {eslint_version or '-'} |"
        ),
        f"| Go manifest | - | - | - | {go_version or '-'} | - | - | - | - | - |",
        f"| Rust manifest | - | - | - | - | edition {rust_edition or '-'} | - | - | - | - |",
        (
            f"| README badges | {readme_versions.get('python', '-') or '-'} | - | - | "
            f"{readme_versions.get('go', '-') or '-'} | {readme_versions.get('rust', '-') or '-'} | "
            f"{readme_versions.get('next', '-') or '-'} | {readme_versions.get('react', '-') or '-'} | - | - |"
        ),
        "",
        "## Findings",
        "",
    ]

    if findings:
        for finding in findings:
            report_lines.append(f"- [{finding.severity}] {finding.message}")
    else:
        report_lines.append("- [OK] No mismatch detected by current audit rules.")

    report_lines.extend(
        [
            "",
            "## Notes",
            "",
            "- This report focuses on version drift and basic compatibility assertions.",
            "- It does not validate runtime ABI/API behavior under load.",
        ],
    )

    return "\n".join(report_lines), findings


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate polyglot version compatibility matrix")
    parser.add_argument(
        "--output-dir",
        default=None,
        help="Output directory for generated report (default: test-results/polyglot-audit)",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Exit non-zero when findings are present.",
    )
    args = parser.parse_args()

    root_dir = Path(__file__).resolve().parents[2]
    output_dir = Path(args.output_dir) if args.output_dir else root_dir / "test-results/polyglot-audit"
    output_dir.mkdir(parents=True, exist_ok=True)

    report, findings = build_report(root_dir)
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    report_file = output_dir / f"version-matrix-{stamp}.md"
    latest_file = output_dir / "version-matrix-latest.md"

    report_file.write_text(report + "\n", encoding="utf-8")
    latest_file.write_text(report + "\n", encoding="utf-8")

    print(f"Version matrix report: {report_file}")
    print(f"Latest report: {latest_file}")
    print(f"Findings: {len(findings)}")

    if args.strict and findings:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
