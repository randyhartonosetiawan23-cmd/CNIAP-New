# Frontend Structure & Integration Audit (Phase 2)

Date: 2026-04-27
Scope: route integrity, navigation coverage, structural consistency, placeholder hygiene

## Summary

- Total pages: 80
- Static routes: 77
- Navigation routes: 54
- Dead navigation routes: 1
- Dead linked routes: 0
- Orphan routes: 11
- Structural violations: 9
- Placeholder findings: 1

## Dead Navigation Routes

- /radius/sessions?view=explorer

## Dead Linked Routes

- None

## Orphan Static Routes

- /dashboard/sessions
- /infrastructure/status
- /nas
- /plans
- /profiles
- /radius-dashboard
- /radius-profiles
- /radius-users
- /sessions
- /vouchers
- /zabbix

## Structural Violations (Missing PageContainer and/or PageHeader)

- /nas :: src/app/nas/page.tsx
- /plans :: src/app/plans/page.tsx
- /profiles :: src/app/profiles/page.tsx
- /radius-dashboard :: src/app/radius-dashboard/page.tsx
- /radius-profiles :: src/app/radius-profiles/page.tsx
- /radius-users :: src/app/radius-users/page.tsx
- /sessions :: src/app/sessions/page.tsx
- /vouchers :: src/app/vouchers/page.tsx
- /zabbix :: src/app/zabbix/page.tsx

## Potential Placeholder Artifacts

- src/app/portal/page.tsx
