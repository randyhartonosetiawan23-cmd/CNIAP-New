# Final validation checklist — RADIUS / Hotspot / Monitoring (2026-04-27)

Sign-off: fill **OK** / **NOK** and owner initials when verified in staging.

| # | Criterion | Status | Notes |
|---|-----------|--------|-------|
| 1 | All monitoring data is accurate (per `accuracy.md` matrix) | | |
| 2 | All hotspot flows work (admin pages + MikroTik HTML templates) | | |
| 3 | All RADIUS interactions are stable (CRUD users, profiles, NAS, CoA) | | |
| 4 | UI is polished and consistent (tokens, PageHeader, tables) | | |
| 5 | No duplicate UI patterns for canonical routes (`/radius/*`, `/hotspot/*`, `/infrastructure/zabbix`) | | |
| 6 | No duplicate logic for session list (Operations + Explorer tabs on `/radius/sessions`) | | |
| 7 | No broken buttons or actions on touched pages | | |
| 8 | No console errors on load for `/radius`, `/radius/sessions`, `/traffic`, `/infrastructure/zabbix` | | |
| 9 | No ESLint / `tsc` / build warnings in CI configuration | | |
|10 | Responsive: desktop / tablet / mobile for hotspot login + monitoring shell | | |
|11 | Enterprise-grade appearance (spacing, hierarchy, states) | | |
|12 | Stable under repeated usage (refresh, filters, exports) | | |

## Automated coverage

- `pnpm lint` — required OK  
- `pnpm type-check` — required OK  
- `pnpm test:unit` — run where Vitest pool is healthy in environment  
- `pnpm test:e2e` — includes `e2e/radius/radius-users.spec.ts` and `e2e/radius/radius-routes-redirect.spec.ts` (redirect smoke)

## Route consolidation (canonical)

| Legacy URL | Canonical |
|------------|-----------|
| `/radius-dashboard` | `/radius` |
| `/radius-users`, `/radius-users/:user` | `/radius/users`, `/radius/users/:user` |
| `/radius-profiles` | `/radius/profiles` |
| `/nas` | `/radius/nas` |
| `/sessions`, `/dashboard/sessions` | `/radius/sessions` (?view=explorer for explorer) |
| `/vouchers` | `/hotspot/vouchers` |
| `/profiles` | `/hotspot/profiles` |
| `/plans` | `/hotspot/plans/internet` |
| `/zabbix` | `/infrastructure/zabbix` |
