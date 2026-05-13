# E2E Testing Quick Start

Karena versi Node.js di server (v18.19.1) lebih lama dari requirement Next.js 16 (>= 20.9.0), kita perlu menjalankan dev server secara manual.

## Setup

1. **Start Dev Server** (in one terminal):
   ```bash
   cd /home/ict-sysadmin/cniap-project/frontend
   # Dev server harus sudah running
   ```

2. **Run Tests** (in another terminal):
   ```bash
   cd /home/ict-sysadmin/cniap-project/frontend
   pnpm dlx playwright test --project=chromium
   ```

## Quick Test Commands

```bash
# Run all tests
pnpm dlx playwright test

# Run specific file
pnpm dlx playwright test e2e/auth/login.spec.ts

# Run with UI (for debugging)
pnpm dlx playwright test --ui

# Show test report
pnpm dlx playwright show-report
```

## Note

WebServer auto-start telah dinonaktifkan dalam `playwright.config.ts` karena keterbatasan versi Node.js.
