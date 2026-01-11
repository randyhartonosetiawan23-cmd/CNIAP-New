# WSL 2 Verification & Migration Guide

## Status: ✅ READY for WSL 2
After analyzing your `docker-compose.dev.yml`, `Makefile`, and codebase, I can confirm that your architecture is **highly compatible** with WSL 2. You can proceed with the migration.

However, because this is a **Network Management System** (involving Radius and UDP), there is one specific network constraint you must be aware of (Point 3 below).

---

## 1. Filesystem Location (CRITICAL)
**DO NOT** clone your project to `/mnt/c/Users/...` or any Windows path.
*   **Why?** Docker IO performance is extremely slow across the Windows<->Linux file boundary.
*   **Correct Way:** Open your Ubuntu terminal and clone it into the Linux filesystem:
    ```bash
    cd ~
    git clone <your-repo-url> campus-nms
    cd campus-nms
    ```

## 2. Docker Compose Configuration
Your `deployment/docker-compose.dev.yml` looks good:
*   **Volumes:** You use relative paths (`../backend:/app`). This will work perfectly inside WSL.
*   **Permissions:** You already handle permissions for `rabbitmq` and `postgres`. Since WSL runs as a normall user (usually `1000:1000`), you shouldn't have the permission headaches often found in bare-metal Linux.

## 3. The Radius / UDP Constraint (⚠️ IMPORTANT)
Your Radius server uses **UDP ports 1812 & 1813**.
*   **The Issue:** WSL 2 "Localhost Forwarding" (accessing WSL ports from Windows) handles TCP well, but **UDP forwarding is historically unreliable**.
*   **The Risk:** If you try to test Radius request **from your Windows Host** (using a tool like NTRadPing) or an external AP, it might fail to reach the container.
*   **The Fix:** If you encounter this, you will need a specific PowerShell Bridge script to forward UDP traffic, OR use "Host Networking" mode (which is cleaner but Windows-only).

## 4. Required Adjustments
None, technically. The code is ready. But for smooth Development Experience, install these in your WSL instance:

1.  **Systemd:** Ensure systemd is enabled to auto-start Docker (if using native Docker Engine).
    *   Check `/etc/wsl.conf`:
        ```ini
        [boot]
        systemd=true
        ```
2.  **Make:** Run `sudo apt install make` (it's essential for your workflow).

## Verification Plan after Migration
Once you move to WSL, run this verification checklist:

1.  [ ] `make up` (Ensure all containers start)
2.  [ ] `curl http://localhost:8000` (Backend TCP check - should work instantly)
3.  [ ] **Radius Test:** You must specifically test UDP reachability.
    *   Command (inside WSL):
        ```bash
        docker compose exec radius radtest testing password localhost 0 testing123
        ```
    *   If that works, try testing from **Windows CMD**:
        *   Use a radius testing tool pointing to `localhost:1812`.

## Conclusion
You are safe to move. The architecture is standard Docker and perfectly suited for WSL 2.
