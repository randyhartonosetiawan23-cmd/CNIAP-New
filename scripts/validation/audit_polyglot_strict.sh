#!/usr/bin/env bash
# Polyglot strict audit runner.
#
# Purpose:
# - Run CI-parity strict checks across backend, frontend, rust, and go.
# - Optionally run full test suites and advisory security checks.
# - Save per-check logs and a markdown summary under test-results/polyglot-audit/.

set -u -o pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
RUN_DIR="${ROOT_DIR}/test-results/polyglot-audit/${TIMESTAMP}"
LOG_DIR="${RUN_DIR}/logs"
SUMMARY_FILE="${RUN_DIR}/summary.md"

WITH_TESTS=0
INCLUDE_ADVISORY=0

STRICT_TOTAL=0
STRICT_FAILURES=0
ADVISORY_TOTAL=0
ADVISORY_FAILURES=0

usage() {
  cat <<'EOF'
Usage:
  bash scripts/validation/audit_polyglot_strict.sh [options]

Options:
  --with-tests        Include full test commands for all stacks.
  --include-advisory  Include advisory-only security checks.
  -h, --help          Show this help.

Exit codes:
  0  All strict checks passed.
  1  One or more strict checks failed.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --with-tests)
      WITH_TESTS=1
      shift
      ;;
    --include-advisory)
      INCLUDE_ADVISORY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      usage
      exit 2
      ;;
  esac
done

mkdir -p "$LOG_DIR"

cat >"$SUMMARY_FILE" <<EOF
# Polyglot Strict Audit Summary

- Timestamp (UTC): $TIMESTAMP
- Repository Root: $ROOT_DIR
- Include Tests: $WITH_TESTS
- Include Advisory: $INCLUDE_ADVISORY

## Results

| Kind | Group | Check | Status | Log |
|------|-------|-------|--------|-----|
EOF

log_row() {
  local kind="$1"
  local group="$2"
  local name="$3"
  local status="$4"
  local log_file="$5"
  local rel_log

  rel_log="${log_file#${ROOT_DIR}/}"
  printf '| %s | %s | %s | %s | %s |\n' "$kind" "$group" "$name" "$status" "$rel_log" >>"$SUMMARY_FILE"
}

run_check() {
  local kind="$1"
  local group="$2"
  local name="$3"
  local command="$4"
  local safe_name
  local log_file

  safe_name="$(echo "${kind}-${group}-${name}" | tr '[:upper:] ' '[:lower:]-' | tr -cd 'a-z0-9._-')"
  log_file="${LOG_DIR}/${safe_name}.log"

  echo "[$kind][$group] $name"
  echo "  cmd: $command"

  if bash -lc "$command" >"$log_file" 2>&1; then
    echo "  status: PASS"
    log_row "$kind" "$group" "$name" "PASS" "$log_file"
  else
    echo "  status: FAIL"
    log_row "$kind" "$group" "$name" "FAIL" "$log_file"
    if [[ "$kind" == "strict" ]]; then
      STRICT_FAILURES=$((STRICT_FAILURES + 1))
    else
      ADVISORY_FAILURES=$((ADVISORY_FAILURES + 1))
    fi
  fi

  if [[ "$kind" == "strict" ]]; then
    STRICT_TOTAL=$((STRICT_TOTAL + 1))
  else
    ADVISORY_TOTAL=$((ADVISORY_TOTAL + 1))
  fi
}

run_check strict tooling "uv available" "command -v uv"
run_check strict tooling "pnpm available" "command -v pnpm"
run_check strict tooling "cargo available" "command -v cargo"
run_check strict tooling "go available" "command -v go"

run_check strict backend "ruff check" "cd '${ROOT_DIR}/backend' && uv run ruff check ."
run_check strict backend "ruff format check" "cd '${ROOT_DIR}/backend' && uv run ruff format --check ."
run_check strict backend "mypy" "cd '${ROOT_DIR}/backend' && uv run python -m mypy ."

run_check strict frontend "eslint zero warnings" "cd '${ROOT_DIR}/frontend' && pnpm exec eslint src --max-warnings=0"
run_check strict frontend "tsc noEmit" "cd '${ROOT_DIR}/frontend' && pnpm exec tsc --noEmit"

run_check strict rust "cargo fmt --check" "cd '${ROOT_DIR}/rust_engine' && cargo fmt --check"
run_check strict rust "cargo clippy -D warnings" "cd '${ROOT_DIR}/rust_engine' && cargo clippy -- -D warnings"

run_check strict go "gofmt clean" "cd '${ROOT_DIR}/go_engine' && [[ -z \"\$(gofmt -l .)\" ]]"
run_check strict go "go vet" "cd '${ROOT_DIR}/go_engine' && go vet ./..."

if [[ "$WITH_TESTS" -eq 1 ]]; then
  run_check strict backend "pytest cov>=80" "cd '${ROOT_DIR}/backend' && uv run python -m pytest tests/ --ignore=tests/e2e --ignore=tests/stress --ignore=tests/k6 --cov=app --cov-report=term-missing --cov-fail-under=80 -q"
  run_check strict frontend "unit tests" "cd '${ROOT_DIR}/frontend' && pnpm test --reporter=verbose"
  run_check strict rust "cargo test" "cd '${ROOT_DIR}/rust_engine' && cargo test --verbose"
  run_check strict go "go test -race" "cd '${ROOT_DIR}/go_engine' && go test -v -race ./..."
fi

if [[ "$INCLUDE_ADVISORY" -eq 1 ]]; then
  run_check advisory backend "pip-audit dry-run" "cd '${ROOT_DIR}/backend' && uv run pip-audit --fix --dry-run"
  run_check advisory frontend "pnpm audit high" "cd '${ROOT_DIR}/frontend' && pnpm audit --audit-level=high"
  run_check advisory rust "cargo-audit" "cd '${ROOT_DIR}/rust_engine' && (command -v cargo-audit >/dev/null 2>&1 || cargo install cargo-audit --locked) && cargo audit"
  run_check advisory go "govulncheck" "cd '${ROOT_DIR}/go_engine' && (command -v govulncheck >/dev/null 2>&1 || go install golang.org/x/vuln/cmd/govulncheck@latest) && govulncheck ./..."
  run_check advisory go "staticcheck" "cd '${ROOT_DIR}/go_engine' && (command -v staticcheck >/dev/null 2>&1 || go install honnef.co/go/tools/cmd/staticcheck@latest) && staticcheck ./..."
fi

{
  echo
  echo "## Totals"
  echo
  echo "- Strict Checks: ${STRICT_TOTAL}"
  echo "- Strict Failures: ${STRICT_FAILURES}"
  echo "- Advisory Checks: ${ADVISORY_TOTAL}"
  echo "- Advisory Failures: ${ADVISORY_FAILURES}"
} >>"$SUMMARY_FILE"

echo
echo "Summary file: $SUMMARY_FILE"
echo "Logs directory: $LOG_DIR"

if [[ "$STRICT_FAILURES" -gt 0 ]]; then
  echo "Strict audit failed: ${STRICT_FAILURES}/${STRICT_TOTAL} checks failed."
  exit 1
fi

echo "Strict audit passed: ${STRICT_TOTAL} checks."
exit 0
