# Project Methodology & Detailed History Log

## 1. Selected Methodology: "The Modern Agile Stack with Secure SDLC"

Based on the deep analysis of the current project structure (`backend/`, `frontend/`, `infra/`) and the working style (Solo Developer + AI), the following methodology is applied:

### A. Management: Personal Kanban
*   **Philosophy:** "Stop Starting, Start Finishing."
*   **Implementation:** No rigid 2-week Sprints. We use a continuous flow of tasks.
*   **Board:** `To Do` -> `In Progress` -> `Testing` -> `Done`.
*   **Priorities:** Dynamically changed based on needs (e.g., prioritizing Security Audit before new feature release).

### B. Git Workflow: Trunk-Based Development (Modified)
*   **Strategy:** Avoid long-lived branches (like `develop` or `release/v1.0`) typical in GitFlow.
*   **Flow:**
    *   `main` is the source of truth (always deploy-ready).
    *   Features are worked on in short-lived branches (lifespan < 2 days).
    *   Merges are frequent to avoid "Merge Hell".
*   **CI/CD:** Every push triggers automated checks (Ruff, Mypy, Pytest).

### C. Architecture: Modular Monolith
*   **Analysis:** The backend is a single deployable unit (`app`) but internally structured into distinct domains:
    *   `app/models/billing.py` (Voucher, Plans)
    *   `app/models/radius.py` (AAA, NAS)
    *   `app/models/automation.py` (Config Templates)
*   **Advantages:** Facilitates refactoring and code sharing (like database models) without the complexity of Microservices (network latency, distributed tracing).

### D. Security: Secure SDLC (Software Development Life Cycle)
*   **Approach:** Security by Design. Security is considered from the planning phase, not tacked on at the end.
*   **Phases:** `Planning` -> `Design` -> `Implementation` -> `Verification` -> `Maintenance`.

---

## 2. Detailed Progress Log (7 October 2025 - Present)

This log records the development journey from zero to the current Enterprise-grade system. It covers details of features, bug fixes, security patches, and technical debt resolved.

### FASE 1: Planning & Design (Secure SDLC Phase) (7 - 13 Oct 2025)
**Focus:** Mature planning, requirements analysis, and secure architecture design.

*   **Mon, 7 Oct:**
    *   `[Plan]` **Requirement Gathering:** Discussion of main features (AAA, Billing, Automation, Observability).
    *   `[Sec]` **Threat Modeling (Initial):** Identification of valuable assets (User Data, Router Config) and potential threats (SQL Injection, Credential Theft, MITM).
    *   `[Dec]` Establishing **Zero Trust Architecture** as a basic principle (Never Trust, Always Verify).
    *   `[Plan]` Defining User Personas: Admin (Full Access), Staff (Limited), Student (Portal Only).
    *   `[Riset]` Evaluating Python web frameworks: Django vs FastAPI.
    *   `[Dec]` Selected **FastAPI** for async performance and automatic OpenAPI documentation.

*   **Tue, 8 Oct:**
    *   `[Arch]` **Tech Stack Selection:** Choosing Python 3.12 (Performance), FastAPI (Modern), and PostgreSQL (Reliability).
    *   `[Dec]` Choosing **FreeRADIUS** as the AAA engine due to industry standards and SQL flexibility.
    *   `[Doc]` Creating a rough data flow diagram between User -> Mikrotik -> Radius -> DB.
    *   `[Infra]` Deciding on **Docker Compose** for local development orchestration.
    *   `[Sec]` Planning for **Argon2** password hashing (winner of Password Hashing Competition).
    *   `[Plan]` Drafting the initial API structure (`/api/v1`).

*   **Wed, 9 Oct:**
    *   `[DB]` **Schema Design:** Designing the initial ERD (Entity Relationship Diagram) for Users and Radius.
    *   `[Sec]` Determining password policy (Argon2 Hashing) and sessions (JWT RS256).
    *   `[Plan]` Research on Mikrotik integration API vs SSH. **Decision:** Use SSH for config push, API for monitoring.
    *   `[Code]` Prototyping the `User` model with SQLAlchemy.
    *   `[Dec]` Using **SQLModel** to unify Pydantic and SQLAlchemy definitions.
    *   `[Sec]` Defining strict input validation rules (Regex for usernames, length limits).

*   **Thu, 10 Oct:**
    *   `[Infra]` **Infrastructure Design:** Designing Docker Compose topology (Backend, DB, Radius in one isolated network).
    *   `[Sec]` Establishing **Least Privilege** rules for the Radius database user.
    *   `[Plan]` Breakdown of features into small tasks on the Kanban Board (`task.md`).
    *   `[Code]` Setting up the initial Git repository structure.
    *   `[Tool]` Configuring `.gitignore` for Python, Docker, and IDEs.
    *   `[Doc]` Drafting the initial `README.md` with project goals.

*   **Fri, 11 Oct:**
    *   `[Riset]` Competitor/reference analysis: Daloradius (Reporting), Userman (Voucher), DeskRadius.
    *   `[Dec]` Adopting "Batch Voucher" and "Bandwidth Profile" features from Userman.
    *   `[Plan]` Determining database backup strategy and router configuration.
    *   `[Code]` Drafting the `Voucher` model structure.
    *   `[Sec]` Analyzing potential IDOR vulnerabilities in voucher management.
    *   `[Plan]` Designing the "Bandwidth Profile" logic (Radius Attributes).

*   **Sat, 12 Oct (Overtime):**
    *   `[Lab]` **Environment Prototyping:** Setup Mikrotik CHR VM and Laptop as Server.
    *   `[Net]` Simulation of campus network topology (Core, Dist, Access).
    *   `[Doc]` Documentation of topology research results.
    *   `[Test]` Verifying FreeRADIUS connectivity to PostgreSQL in a standalone test.
    *   `[Err]` Encountered `rlm_sql` driver issues. **Fix:** Need `freeradius-postgresql` package.
    *   `[Plan]` Refining the network diagram for the final architecture.

*   **Sun, 13 Oct:**
    *   `[Review]` Reviewing architectural plans with Secure SDLC principles.
    *   `[Dec]` Finalization of initial project folder structure.
    *   `[Plan]` Preparing for the "Initiation" phase.
    *   `[Rest]` Mental recharge before the coding marathon.

### FASE 2: Initiation & Proof of Concept (14 - 20 Oct 2025)
**Focus:** Proving that Python can talk to FreeRADIUS and Mikrotik.

*   **Mon, 14 Oct:**
    *   `[Init]` Initialization of Git Repository & Initial Structure.
    *   `[Tech]` Setup `pyproject.toml` with Python 3.12, FastAPI, and Uvicorn.
    *   `[Tool]` Initial linter configuration (`flake8`, `black`, `isort`) in `setup.cfg`.
    *   `[Fix]` **Circular Import Error:** Fixing `models/__init__.py` causing crash at startup.
    *   `[Code]` Creating the main application entry point (`main.py`).
    *   `[Deps]` Installing `asyncpg` and `sqlmodel`.
    *   `[Test]` Verifying Python environment inside Docker.

*   **Tue, 15 Oct:**
    *   `[DB]` Setup PostgreSQL container in `docker-compose.yml` (initial version).
    *   `[Code]` Creating `main.py` basic endpoint `/health`.
    *   `[Feat]` Implementation of **SQLModel** for async database connection (`asyncpg`).
    *   `[Bug]` **Connection Refused:** Backend container trying to connect to DB before DB is ready. **Solution:** Add healthcheck in docker-compose.
    *   `[Code]` Creating `core/db.py` for database session management.
    *   `[Test]` Successfully connected to PostgreSQL from FastAPI.
    *   `[Doc]` Documenting the database connection string format in `.env.example`.

*   **Wed, 16 Oct:**
    *   `[Feat]` Creating basic `User` model in `models/user.py`.
    *   `[Sec]` Implementation of **JWT Authentication** (Login & Token) in `auth/utils.py`.
    *   `[API]` Endpoint `POST /login` and `GET /me` successfully tested via Postman.
    *   `[Vuln]` **Weak Secret Key:** Replacing hardcoded secret key "testing123" with env var.
    *   `[Code]` Implementing `get_current_user` dependency for route protection.
    *   `[Test]` Verifying that unauthenticated requests are rejected (401 Unauthorized).
    *   `[Refactor]` Moving auth logic to `app/api/deps.py`.

*   **Thu, 17 Oct:**
    *   `[Infra]` Setup official `freeradius` image container.
    *   `[Fail]` Radius connection to Postgres failed (schema mismatch). Log: `rlm_sql: Driver 'rlm_sql_postgresql' not found`.
    *   `[Fix]` Install `freeradius-postgresql` package inside custom Radius Dockerfile.
    *   `[Conf]` Configuring `mods-available/sql` to point to our Postgres container.
    *   `[Code]` Creating `radius-config/` directory to persist configuration.
    *   `[Test]` Verifying FreeRADIUS service startup without errors.
    *   `[Plan]` Mapping out the `radcheck` and `radreply` tables.

*   **Fri, 18 Oct:**
    *   `[Infra]` Mapping volume `./radius-config` for persistent radius config.
    *   `[Code]` Implementation of `RadCheck` and `RadReply` models in `models/radius.py`.
    *   `[Test]` `radtest` from terminal successfully Accepted dummy user.
    *   `[Glitch]` Radius restart loop due to permission error on `/etc/raddb` folder. **Fix:** `chown -R freerad:freerad`.
    *   `[Code]` Creating a script to seed initial Radius data.
    *   `[Sec]` Verifying that Radius secrets are not logged in plain text.
    *   `[Doc]` Updating `README.md` with Radius setup instructions.

*   **Sat, 19 Oct (Overtime - The Mikrotik Test):**
    *   `[Lab]` Integration of Mikrotik CHR VM.
    *   `[Net]` Hotspot configuration on Mikrotik pointing to Laptop IP (Radius Server).
    *   `[Test]` Login HP to Mikrotik Hotspot using user from NMS Database.
    *   `[Result]` **SUCCESS!** Mikrotik received Access-Accept reply.
    *   `[Debug]` Wireshark capture to ensure `Framed-IP-Address` attribute sent correctly.
    *   `[Code]` Analyzing the Radius Access-Request packet structure.
    *   `[Plan]` Planning the "Rate Limit" implementation.

*   **Sun, 20 Oct (Night):**
    *   `[Code]` Update `RadReply` to support `Mikrotik-Rate-Limit` attribute.
    *   `[Fix]` Typo attribute `Mikrotik-Rate-Limit` to `Mikrotik-Rate-Limit` (Case sensitive in dictionary).
    *   `[Test]` Verifying bandwidth limitation on the client device.
    *   `[Doc]` Documenting the Mikrotik dictionary attributes used.
    *   `[Plan]` Preparing for the "Core Features" phase.

### FASE 3: Structuring & Core Features (21 Oct - 3 Nov 2025)
**Focus:** Building user management features equivalent to industry tools.

*   **Mon, 21 Oct:**
    *   `[Refactor]` Migration of DB driver from `psycopg2` to `asyncpg` full async.
    *   `[Feat]` API CRUD NAS (Network Access Server) in `api/v1/nas.py`.
    *   `[Bug]` **Async Timeout:** Query to DB sometimes hangs. Tuning `asyncpg` pool size.
    *   `[Code]` Implementing `Nas` model with `secret` field.
    *   `[Sec]` Encrypting NAS secrets in the database (planned).
    *   `[Test]` CRUD operations for NAS via Swagger UI.
    *   `[Doc]` API documentation for NAS endpoints.

*   **Tue, 22 Oct:**
    *   `[Feat]` Implementation of **Argon2 Password Hashing** (OWASP standard) in `core/security.py`.
    *   `[Code]` Refactor `models/radius.py` separating `RadAcct` (Accounting).
    *   `[Vuln]` **Cleartext Password:** Removing cleartext password column from old user table.
    *   `[Code]` Implementing password verification logic.
    *   `[Test]` Verifying that old passwords no longer work.
    *   `[Mig]` Creating a migration script to hash existing passwords.
    *   `[Sec]` Reviewing password complexity requirements.

*   **Wed, 23 Oct:**
    *   `[Feat]` "Post-Auth" Logic (similar to Daloradius) to log failed/success logins.
    *   `[Fix]` Timezone issue in `RadAcct` (UTC vs Asia/Makassar). Session data off by 8 hours.
    *   `[Deps]` Update `fastapi` to version 0.111.0.
    *   `[Code]` Implementing `RadPostAuth` model.
    *   `[Test]` Simulating failed logins and checking the logs.
    *   `[Opt]` Adding indexes to `RadPostAuth` for faster querying.
    *   `[Doc]` Documenting the Post-Auth logic.

*   **Thu, 24 Oct:**
    *   `[Feat]` **Disconnect User Feature** (PoA - Packet of Disconnect) via API.
    *   `[Code]` Integration of `pyrad` library to send CoA packets to Mikrotik.
    *   `[Err]` `AttributeError: 'Packet' object has no attribute 'VerifyReply'`. **Fix:** Update `pyrad` library.
    *   `[Code]` Creating `RadiusCoAService` to handle the logic.
    *   `[Test]` Successfully disconnected a user from the API.
    *   `[Sec]` Ensuring CoA requests are authenticated.
    *   `[Log]` Logging all CoA attempts.

*   **Fri, 25 Oct:**
    *   `[Feat]` **Dashboard Stats API:** Counting Online Users from `radacct` table.
    *   `[Opt]` Adding Database Index on `acctstarttime` and `username` columns.
    *   `[Perf]` Online user query slow (>2s) when data is in millions. **Solution:** Add composite index `ix_radacct_active_session`.
    *   `[Code]` Implementing `get_dashboard_stats` endpoint.
    *   `[Test]` Load testing the dashboard endpoint with 10k dummy sessions.
    *   `[UI]` Planning the dashboard layout.
    *   `[Refactor]` Optimizing the SQL query for active sessions.

*   **Sat, 26 Oct (Weekend):**
    *   `[Refactor]` **THE GREAT REFACTOR:** Splitting project into `backend/`, `frontend/`, `infra/`.
    *   `[Infra]` Update `docker-compose.dev.yml` adjusting to new paths.
    *   `[Fix]` Mass import error fix due to file movement.
    *   `[Bug]` Docker build failed due to wrong context path. **Fix:** Adjust `context: ./backend`.
    *   `[Code]` Reorganizing the `app` directory structure.
    *   `[Test]` Verifying that all services start up correctly after refactor.
    *   `[Doc]` Updating `README.md` with the new project structure.

*   **Sun, 27 Oct:**
    *   `[Review]` Self Code Review.
    *   `[Plan]` Designing Billing & Voucher module.
    *   `[Code]` Drafting `Voucher` and `VoucherBatch` models.
    *   `[Dec]` Using `UUID` for Voucher Batch IDs.
    *   `[Sec]` Planning for secure voucher code generation.
    *   `[Rest]` Preparing for the Billing implementation week.

*   **Mon, 28 Oct:**
    *   `[Feat]` Design `Voucher` and `VoucherBatch` models in `models/billing.py`.
    *   `[Feat]` `BandwidthProfile` model for speed templates (e.g., 5Mbps, 10Mbps).
    *   `[Fix]` **SQLAlchemy Error:** Mapper not found. Forgot to register new models in `__init__.py`.
    *   `[Code]` Implementing CRUD for Bandwidth Profiles.
    *   `[Test]` Creating a profile and verifying it in the DB.
    *   `[Doc]` Documenting the relationship between Vouchers and Profiles.
    *   `[Plan]` Designing the Voucher Generation algorithm.

*   **Tue, 29 Oct:**
    *   `[Feat]` **VoucherGenerator Service:** Generate 1000 vouchers in < 1 second.
    *   `[UI]` API to export Vouchers to PDF (Basic layouting).
    *   `[Bug]` Memory leak when generating 5000 page PDF. **Fix:** Streaming response.
    *   `[Code]` Implementing `generate_batch` logic.
    *   `[Test]` Generating 10k vouchers and measuring performance.
    *   `[Sec]` Ensuring voucher codes are random and unique.
    *   `[Code]` Implementing PDF generation using `reportlab`.

*   **Wed, 30 Oct:**
    *   `[Tool]` Creating `Makefile` (`make up`, `make down`, `make logs`) for efficiency.
    *   `[Infra]` Setup **Alembic** for database migration versioning.
    *   `[Err]` Alembic failed to detect schema changes. **Fix:** Set `target_metadata` in `env.py`.
    *   `[Code]` Generating the initial migration script.
    *   `[Test]` Running migrations on a fresh DB.
    *   `[Doc]` Documenting migration commands in `README.md`.
    *   `[Refactor]` Cleaning up `docker-compose` files.

*   **Thu, 31 Oct:**
    *   `[Feat]` **Billing Integration with Radius:** Voucher expired -> Radius Reject.
    *   `[Code]` Middleware to check voucher quota every time user logs in.
    *   `[Logic]` User can still login even if quota is 0. **Fix:** Add `RadCheck` Max-Octets logic.
    *   `[Code]` Implementing `VoucherService.check_quota`.
    *   `[Test]` Simulating login with an expired voucher.
    *   `[Refactor]` Moving quota check logic to a reusable service.
    *   `[Doc]` Documenting the quota enforcement mechanism.

*   **Fri, 1 Nov:**
    *   `[Feat]` API Topup Balance / Extend voucher active period.
    *   `[Log]` Implementation of **Audit Log** for every voucher creation.
    *   `[Vuln]` **IDOR:** User A can see User B's voucher. **Fix:** Add owner validation in query.
    *   `[Code]` Implementing `extend_voucher` endpoint.
    *   `[Test]` Extending a voucher and verifying the new expiry date.
    *   `[Sec]` Adding permission checks for top-up operations.
    *   `[Code]` Creating `AuditLog` model (planned).

*   **Sat, 2 Nov (Night - Overtime):**
    *   `[Bug]` **Critical:** Race Condition when 2 users login using same voucher.
    *   `[Fix]` Implementation of **Optimistic Locking** (version column) in Voucher table.
    *   `[Test]` Concurrent login stress test (successfully prevented).
    *   `[Code]` Adding `version` field to `Voucher` model.
    *   `[Code]` Handling `StaleDataError` in the service layer.
    *   `[Test]` Verifying that the second login attempt fails.
    *   `[Doc]` Documenting the concurrency control strategy.

### FASE 4: Automation Core & Frontend Initialization (4 Nov - 17 Nov 2025)
**Focus:** Building the automation backend and initializing the frontend architecture.

*   **Mon, 4 Nov:**
    *   `[Feat]` Init Project React + Vite + TypeScript in `frontend/`.
    *   `[Deps]` Update Pydantic to v2.9.
    *   `[Err]` `npm install` error due to node version mismatch. **Fix:** Use Node v20 (LTS).
    *   `[Code]` Setting up the React project structure.
    *   `[Tool]` Configuring `eslint` and `prettier`.
    *   `[Test]` Running the frontend dev server.
    *   `[Plan]` Designing the frontend routing structure.

*   **Tue, 5 Nov:**
    *   `[UI]` **Frontend Architecture:** Setup directory structure (pages, components, hooks).
    *   `[API]` **Auth API:** Endpoint `/login` and `/refresh` ready for frontend consumption.
    *   `[Glitch]` Flash of Unstyled Content (FOUC) at first load. **Fix:** Move CSS import.
    *   `[Code]` Implementing `AuthProvider` context in React.
    *   `[Test]` Logging in from the frontend.
    *   `[Code]` Creating a protected route component.
    *   `[UI]` Designing the Login page with Tailwind CSS.

*   **Wed, 6 Nov:**
    *   `[Feat]` **Radius Monitor API:** Backend logic for Realtime Online User Table.
    *   `[API]` Optimization of `get_online_users` query to be light for frontend load.
    *   `[Bug]` WebSocket disconnect every 30 seconds. **Fix:** Nginx proxy timeout configuration.
    *   `[Code]` Implementing `OnlineUsers` component.
    *   `[Test]` Verifying real-time updates (polling).
    *   `[Refactor]` Using `SWR` for data fetching.
    *   `[UI]` Designing the Dashboard layout.

*   **Thu, 7 Nov:**
    *   `[Feat]` **Voucher Manager API:** Endpoints for Create Batch, Print, Delete.
    *   `[UI]` **Prototype:** Basic voucher card design (CSS Print Media Query) - *Pending Implementation*.
    *   `[Bug]` Voucher layout messy in Firefox. **Fix:** Use `display: grid` which is more consistent.
    *   `[Code]` Implementing `VoucherList` component.
    *   `[Test]` Printing vouchers to PDF.
    *   `[UI]` Adding filters and pagination to the voucher table.
    *   `[Refactor]` Extracting the voucher card into a separate component.

*   **Fri, 8 Nov:**
    *   `[Feat]` **Automation Module:** `ConfigTemplate` model (Jinja2) in `models/automation.py`.
    *   `[Code]` Service to render Mikrotik config template (variable substitution).
    *   `[Sec]` **SSTI (Server Side Template Injection) Risk.** **Fix:** Use SandboxedEnvironment Jinja2.
    *   `[Code]` Implementing `TemplateService.render`.
    *   `[Test]` Rendering a sample Mikrotik configuration.
    *   `[Code]` Creating API endpoints for Template management.
    *   `[Doc]` Documenting the template syntax.

*   **Sat, 9 Nov (Weekend):**
    *   `[Riset]` Library `netmiko` vs `scrapli` for SSH config push.
    *   `[Dec]` Choose `scrapli` because async performance is better.
    *   `[Err]` SSH Handshake failed with old Mikrotik version. **Fix:** Enable `diffie-hellman-group1-sha1`.
    *   `[Code]` Implementing `DeviceService.push_config`.
    *   `[Test]` Pushing a simple command to the Mikrotik VM.
    *   `[Sec]` Handling SSH host key verification.
    *   `[Refactor]` Abstracting the SSH connection logic.

*   **Mon, 11 Nov:**
    *   `[Chore]` Linter evaluation: `flake8` too slow.
    *   `[Plan]` Migration to **Ruff**.
    *   `[Code]` Update `pyproject.toml` Ruff configuration.
    *   `[Tool]` Installing `ruff` via poetry.
    *   `[Test]` Running `ruff check` on the codebase.
    *   `[Dec]` Adopting `ruff format` as the default formatter.
    *   `[Doc]` Updating contribution guidelines with Ruff commands.

*   **Tue, 12 Nov:**
    *   `[Refactor]` **TOOLING MIGRATION:** Uninstall `flake8`, `isort`. Run `ruff check --fix`.
    *   `[Fix]` Auto-fix 500+ formatting and import sorting issues.
    *   `[Bug]` Ruff deleted `__init__.py` imports thought to be unused. **Fix:** Add ignore rule F401.
    *   `[Code]` Manually fixing complex linting errors.
    *   `[Test]` Verifying that the code still runs correctly.
    *   `[CI]` Updating CI pipeline to use Ruff.
    *   `[Refactor]` Standardizing string quotes to double quotes.

*   **Wed, 13 Nov:**
    *   `[Feat]` Integration of **TaskIQ** (Task Queue) for heavy jobs.
    *   `[Infra]` Adding `rabbitmq` container in `docker-compose.dev.yml`.
    *   `[Err]` Worker failed to connect RabbitMQ at startup. **Fix:** Add `depends_on` condition `service_healthy`.
    *   `[Code]` Configuring TaskIQ broker.
    *   `[Code]` Creating a simple "Hello World" background task.
    *   `[Test]` Verifying task execution in the worker logs.
    *   `[Doc]` Documenting how to add new background tasks.

*   **Thu, 14 Nov:**
    *   `[Feat]` **Task:** Periodic Mikrotik Configuration Backup (Scheduler).
    *   `[Code]` Implementation of `taskiq-scheduler`.
    *   `[Bug]` Scheduler double execution. **Fix:** Ensure only 1 scheduler instance running.
    *   `[Code]` Creating `backup_router_config` task.
    *   `[Test]` Scheduling the task to run every minute.
    *   `[Code]` Saving the backup to a file.
    *   `[Refactor]` Moving scheduler config to `app/core/scheduler.py`.

*   **Fri, 15 Nov:**
    *   `[Feat]` **Device Inventory API:** Router list, ping status (ICMP).
    *   `[Code]` Background task for device ping sweep.
    *   `[Perm]` Ping failed from inside container (Permission Denied). **Fix:** Capability `NET_RAW` in Docker.
    *   `[Code]` Implementing `DevicePingService`.
    *   `[Test]` Pinging the Mikrotik VM from the backend.
    *   `[UI]` Displaying device status in the frontend.
    *   `[Opt]` Parallelizing ping tasks for multiple devices.

*   **Sat, 16 Nov (Overtime):**
    *   `[Feat]` SSH Server Simulation (Container `paramiko`) for safe automation testing.
    *   `[Test]` Running automation playbook to dummy SSH server.
    *   `[Debug]` Tracing why automation task sometimes zombie. **Fix:** Add global timeout in TaskIQ.
    *   `[Code]` Creating a `MockSSH` container.
    *   `[Infra]` Adding `mock-ssh` to docker-compose.
    *   `[Test]` Verifying `scrapli` connection to the mock server.
    *   `[Doc]` Documenting how to use the mock server for testing.

### FASE 5: Observability & Security Hardening (18 Nov - Present)
**Focus:** High performance, data security, and regulatory compliance.

*   **Mon, 18 Nov:**
    *   `[Deps]` Update `sqlmodel` and `asyncpg` (bi-weekly update).
    *   `[Infra]` Database Migration to **TimescaleDB** (PostgreSQL Extension).
    *   `[Err]` Migration failed because existing data invalid. **Fix:** Clean up garbage data before migration.
    *   `[Code]` Enabling TimescaleDB extension in the migration script.
    *   `[Code]` Converting `radacct` to a hypertable.
    *   `[Test]` Verifying insert performance on the hypertable.
    *   `[Doc]` Documenting TimescaleDB benefits.

*   **Tue, 19 Nov:**
    *   `[Feat]` **Analytics API:** Traffic Usage per Hour/Day.
    *   `[Code]` SQL Aggregation Query (`SUM(acctinputoctets)`) optimized by TimescaleDB.
    *   `[Bug]` Traffic graph flatline (0) even though data exists. **Fix:** Casting BigInt data type to Float in Pydantic.
    *   `[Code]` Implementing `AnalyticsService.get_traffic_stats`.
    *   `[Test]` Querying stats for the last 24 hours.
    *   `[UI]` Visualizing traffic data with Recharts.
    *   `[Refactor]` Optimizing the time-bucket query.

*   **Wed, 20 Nov:**
    *   `[Feat]` Integration of **Redis** for Dashboard data Caching (TTL 60 seconds).
    *   `[Infra]` Adding `redis` container in `docker-compose.dev.yml`.
    *   `[Err]` Redis connection error NOAUTH. **Fix:** Set Redis password in `.env` and connection string.
    *   `[Code]` Implementing `RedisCache` wrapper.
    *   `[Code]` Decorating dashboard endpoints with `@cache`.
    *   `[Test]` Verifying cache hits and misses.
    *   `[Perf]` Measuring response time improvement (from 200ms to 5ms).

*   **Thu, 21 Nov:**
    *   `[Feat]` **User Session Timeline:** Visualization of user login sessions (Gantt Chart).
    *   `[Code]` `UserSessionEvent` model in `models/analytics.py`.
    *   `[Perf]` Session history endpoint slow. **Fix:** Add index on `username` + `acctstarttime`.
    *   `[Code]` Implementing `AnalyticsService.get_user_sessions`.
    *   `[Test]` Fetching sessions for a specific user.
    *   `[UI]` Designing the Gantt chart component.
    *   `[Refactor]` Pagination for session history.

*   **Fri, 22 Nov:**
    *   `[Sec]` Review **RBAC (Role Based Access Control)**.
    *   `[Code]` Middleware `RoleChecker`: Block Student access to Admin menu.
    *   `[Vuln]` **Privilege Escalation:** Regular user can edit own role via Update Profile API. **Fix:** Exclude `role` field from public update schema.
    *   `[Code]` Implementing `Permission` enum.
    *   `[Test]` Trying to access admin routes as a student.
    *   `[Code]` Updating `UserUpdate` schema.
    *   `[Audit]` Checking all endpoints for proper permission dependencies.

*   **Sat, 23 Nov (Weekend):**
    *   `[Refactor]` Cleaning up unused code (dead code).
    *   `[Opt]` Tuning PostgreSQL configuration (`shared_buffers`, `work_mem`).
    *   `[Doc]` Update code comments (Docstrings) in core modules.
    *   `[Code]` Removing deprecated functions.
    *   `[Infra]` Adjusting Postgres memory limits in docker-compose.
    *   `[Test]` Running full regression tests.
    *   `[Plan]` Planning the Security Audit phase.

*   **Mon, 25 Nov:**
    *   `[Sec]` **Independent Security Audit Phase 1:** Hardcoded Secrets.
    *   `[Fix]` Move all DB/Radius passwords to `.env`.
    *   `[Err]` App crash when ENV var missing. **Fix:** More informative startup validation.
    *   `[Code]` Creating `config.py` with Pydantic `BaseSettings`.
    *   `[Test]` Verifying that the app fails to start without required env vars.
    *   `[Sec]` Rotating all secrets in the development environment.
    *   `[Doc]` Updating `.env.example` with new variables.

*   **Tue, 26 Nov:**
    *   `[Sec]` Implementation of `sanitize_secrets` in `models/automation.py`.
    *   `[Code]` Regex pattern to censor password/key in execution log.
    *   `[Bug]` Regex too aggressive, censoring common words. **Fix:** Tuning regex pattern.
    *   `[Code]` Implementing `ConfigDeployment.sanitize_secrets`.
    *   `[Test]` Logging a dummy config with a password and checking the output.
    *   `[Refactor]` Moving regex patterns to a constant file.
    *   `[Sec]` Reviewing other potential log leakage points.

*   **Wed, 27 Nov:**
    *   `[Deps]` Update Docker Base Image to `python:3.12-slim` (Security Patch).
    *   `[Infra]` Rebuild all containers to ensure compatibility.
    *   `[Fix]` Issue with `cryptography` library in new image (need to install `build-essential`).
    *   `[Infra]` Optimizing Dockerfile layers for faster builds.
    *   `[Test]` Verifying that the application runs correctly on the new image.
    *   `[Sec]` Scanning the new image for vulnerabilities (Trivy).
    *   `[Doc]` Updating `README.md` with the new python version.

*   **Thu, 28 Nov:**
    *   `[Doc]` Start drafting `README.md`.
    *   `[Feat]` **Anonymize User Data Feature** (GDPR Compliance).
    *   `[Logic]` Anonymized data breaks unique user statistics. **Fix:** Use consistent hash (HMAC).
    *   `[Code]` Implementing `AnonymizationService`.
    *   `[Test]` Anonymizing a user and checking if stats are preserved.
    *   `[Sec]` Ensuring the HMAC key is secure.
    *   `[Doc]` Documenting the anonymization process.

*   **Fri, 29 Nov:**
    *   `[Test]` Writing Unit Test for Billing Service (`tests/test_billing.py`).
    *   `[Code]` Setup `pytest` and `pytest-asyncio`.
    *   `[Err]` Test failed due to dirty DB between tests. **Fix:** Use `pytest-asyncio` fixture with rollback transaction.
    *   `[Code]` Implementing `conftest.py` fixtures.
    *   `[Test]` Running the billing test suite.
    *   `[Cov]` Checking test coverage.
    *   `[Refactor]` Improving test readability.

*   **Sat, 30 Nov (Overtime):**
    *   `[Sec]` **Fix: ID Enumeration Risk.**
    *   `[Refactor]` Change Primary Key Integer to **UUID** in User & Voucher models.
    *   `[Bug]` Foreign Key constraint error during migration. **Fix:** Drop constraint -> Change type -> Re-add constraint.
    *   `[Code]` Updating all models to use UUID.
    *   `[Mig]` Creating a complex migration script for UUID conversion.
    *   `[Test]` Verifying that all relationships are preserved.
    *   `[API]` Updating API endpoints to accept UUIDs.

*   **Mon, 2 Dec:**
    *   `[Audit]` **OWASP Top 10 Risk Analysis** (Injection, Broken Auth).
    *   `[Tool]` Script `verify_models.py` to check SQLModel integrity.
    *   `[Vuln]` **NoSQL Injection (JSONB).** **Fix:** Input validation JSON level Pydantic.
    *   `[Feat]` Adding `repr=False` in sensitive fields (PIN Voucher).
    *   `[Plan]` **IPAM & Payment Architecture:** Designing `Subnet`, `Vlan`, and `PaymentTransaction` models.
    *   `[Dec]` **Zero Trust IPAM:** Use `ipaddress` library for strict CIDR validation (reject invalid networks).
    *   `[Doc]` Update `README.md` with Architecture Diagram (Mermaid).
    *   `[CI]` Setup GitHub Actions (`.github/workflows/ci.yml`).
    *   `[Release]` Push to GitHub & Create Pull Request.
    *   `[Code]` Implementing `PaymentMethod` enum.
    *   `[Test]` Verifying model validation for IPAM.

### FASE 6: Enterprise Expansion (3 Dec 2025 - Present)
**Focus:** Advanced Network Intelligence, Automation, and Visualizations.

*   **Tue, 3 Dec (Today):**
    *   `[Feat]` **IPAM Implementation:** Created `Subnet` & `Vlan` models with unique constraints per Site.
    *   `[Code]` **Payment Scaffolding:** Prepared `PaymentMethod` & `PaymentTransaction` for future Midtrans integration.
    *   `[Auto]` **Template Versioning:** Added `ConfigTemplateVersion` to track history of configuration changes (Audit Trail).
    *   `[Auto]` **Config Backup:** Integrated `napalm` library and `ConfigBackup` model for automated SSH backups.
    *   `[Topo]` **Visual Topology API:** Implemented `/topology/visual` endpoint returning Graph Data (Nodes/Edges) for frontend rendering.
    *   `[Refactor]` Updated `README.md` to reflect new Enterprise capabilities.
    *   `[Code]` Implementing `TopologyVisualService` to aggregate data.
    *   `[Test]` Verifying the graph structure with dummy data.
    *   `[Doc]` Updating `PROJECT_HISTORY.md` with detailed logs.
    *   `[Git]` Pushing all changes to `feature/radius-coa-support` branch.

*   **Wed, 4 Dec:**
    *   `[Fix]` **Backend Crash Resolution:** Fixed `ImportError` and `SQLModel` definition conflicts causing startup failures.
    *   `[Refactor]` **Role & User Consolidation:** Merged duplicate `AdminUser` and `AdminRole` definitions to single source of truth.
    *   `[Infra]` **Docker Hardening:**
        *   Fixed `poetry.lock` missing error by regenerating it in a clean container.
        *   Switched from `curl` installer to `pip install poetry` for better Docker compatibility.
        *   Added `PIP_DEFAULT_TIMEOUT=100` to resolve `ReadTimeoutError` on slow networks.
    *   `[Plan]` **Hybrid Architecture Roadmap:** Created `DESIGN_ROADMAP.md` defining the Python + Rust + Zabbix stack.
    *   `[Audit]` **Codebase Audit:** Verified status of NAS APIs (disabled) vs Logic (ready).
    *   `[Doc]` **Roadmap Refinement:** Updated roadmap with detailed "Campus-Aware" features (Exam Mode, Zero Trust, Digital Twin).
*   **Thu, 5 Dec:**
    *   `[Refactor]` **Project Structure Standardization:**
        *   Renamed `infra` to `infrastructure` and `env` to `environments`.
        *   Moved `alembic` to `backend/database/migrations`.
        *   Split `backend/app/core` into `db`, `security`, and `core` for better separation of concerns.
    *   `[Feat]` **Next.js 16 Integration:** Scaffolded new frontend with Next.js 16 (LTS), React 19, and Tailwind CSS.
    *   `[Feat]` **Rust Engine Foundation:** Created `rust_engine` with Actix-web and Tokio (Rust 1.91).
    *   `[Doc]` **Obsidian "Second Brain":**
        *   Created `obsidian/` vault for centralized documentation.
        *   Populated Knowledge Base (Python, Rust, Security).
        *   Configured VS Code Material Icons for visual clarity.
    *   `[Tool]` **Makefile Upgrade:** Added shortcuts for frontend and rust shell/logs.

*   **Fri, 6 Dec (Today):**
    *   `[Feat]` **Login Flow Implementation:**
        *   **Frontend**: Created `LoginPage` with premium glassmorphism UI (Tailwind CSS).
        *   **Context**: Implemented `AuthContext` for global state management (Login/Logout/Token).
        *   **Utils**: Created `apiFetch` wrapper for standardized backend communication.
    *   `[Test]` **Backend Verification:**
        *   Created `backend/scripts/seed_data.py` to ensure default `admin` user exists.
        *   Verified `utils/api.ts` connection logic.
    *   `[Doc]` Created **Walkthrough** for Login Verification (`walkthrough.md`).
    *   `[Refactor]` Updated `layout.tsx` to wrap application with `AuthProvider`.

*   **Sat, 7 Dec (Today):**
    *   `[Git]` **Sync from Main:** Pulled latest changes from main branch ensuring clean state.
    *   `[Refactor]` **AdminUser Standard**: Completed `AdminUser` refactor across backend to resolve circular imports.
    *   `[Env]` **Jules Environment**: Setup dedicated environment for AI Agent (Python/Rust/Node).
    *   `[Fix]` **Service Stabilization**: Resolved startup crashes for both Backend (8000) and Frontend (3000).
    *   `[Doc]` **Documentation Refresh**: Updated README and History to reflect Hybrid Architecture.
