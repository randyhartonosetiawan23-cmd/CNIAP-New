# Polyglot Audit Guide (Implementation Phase 1)

This guide defines the executable baseline for strict quality and compatibility audit
across Python, Frontend, Rust, and Go.

## Commands

From repository root:

```bash
# Strict lint/type parity checks (fast baseline)
make audit-polyglot

# Strict lint/type checks + full tests
make audit-polyglot-full

# Generate version compatibility matrix report
make audit-version-matrix
```

Direct script execution:

```bash
bash scripts/validation/audit_polyglot_strict.sh
bash scripts/validation/audit_polyglot_strict.sh --with-tests
bash scripts/validation/audit_polyglot_strict.sh --with-tests --include-advisory
python3 scripts/validation/audit_version_matrix.py
python3 scripts/validation/audit_version_matrix.py --strict
```

## Output Artifacts

All generated outputs are stored under:

- `test-results/polyglot-audit/`

Main artifacts:

- `summary.md` (strict/advisory check table + totals)
- `logs/*.log` (per-check execution logs)
- `version-matrix-*.md` and `version-matrix-latest.md`

## Scope of Current Implementation

The baseline audit currently covers:

- Strict gates aligned with CI parity intent:
  - Backend: Ruff, format check, Mypy
  - Frontend: ESLint zero warnings, TypeScript noEmit
  - Rust: fmt check, clippy deny warnings
  - Go: gofmt clean check, go vet
- Optional strict test executions for each stack via `--with-tests`
- Optional advisory checks via `--include-advisory`
- Version drift and compatibility reporting (CI env vs manifests vs README badges)

## Notes

- Strict script exits non-zero only for strict check failures.
- Advisory failures are reported but do not affect strict exit code.
- Version matrix script exits non-zero only when called with `--strict` and mismatches exist.
