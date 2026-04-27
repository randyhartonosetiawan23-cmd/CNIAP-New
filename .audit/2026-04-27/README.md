# Baseline freeze — 2026-04-27

## Phase 0 snapshot

Commands intended to be captured here:

| Command | Location | Notes |
|---------|----------|-------|
| `pnpm lint` | `frontend-lint.txt` | Baseline may show existing issues; P9 targets zero errors |
| `pnpm type-check` | `frontend-typecheck.txt` | |
| `pnpm test:unit` | `frontend-unit.txt` | |
| `pnpm audit:structure:strict` | `frontend-structure.txt` | |
| `pnpm build` | `frontend-build.txt` | |
| `make lint` / `make test` | `backend-*.txt` | From repo root |

## Route consolidation (P1)

- Canonical RADIUS: `/radius`, `/radius/users`, `/radius/users/[username]`, `/radius/profiles`, `/radius/nas`, `/radius/sessions`
- Canonical hotspot: `/hotspot/profiles`, `/hotspot/vouchers`, `/hotspot/plans`, `/hotspot/plans/internet` (billing plans; distinct from voucher templates)
- Canonical Zabbix: `/infrastructure/zabbix` (full console UI merged from former `/zabbix`)

Legacy paths use `permanentRedirect()` (308) from Next.js `next/navigation`.
