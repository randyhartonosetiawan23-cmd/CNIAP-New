<!-- [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id] -->
<!-- CHANGE: Establish the server-first investigation and implementation workflow. -->
<!-- REASON: Runtime configuration and service source for this project live on the remote CNIAP host; local checkout snapshots are not authoritative. -->
<!-- IMPACT: All future repository investigations, diagnostics, and implementation planning. -->
<!-- REF: none -->

<!-- [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id] -->
<!-- CHANGE: Add a mandatory remote-source update gate before build or deployment. -->
<!-- REASON: Prevent fixes from existing only in a local patch workspace or container image while the authoritative server source remains stale. -->
<!-- IMPACT: All source edits, verification, image builds, and deployments. -->
<!-- REF: REMOTE-SOURCE-UPDATE-GATE-2026-09-20 -->

# CNIAP Operating Instructions

## Server-first source of truth

- Treat `ict-sysadmin@10.200.0.254:2284`, project path
  `/home/ict-sysadmin/cniap-project`, as the runtime source of truth.
- Begin investigations on the server: inspect the live project, container mounts,
  service configuration, database state, and logs before relying on local files.
- The local checkout is a patch, review, and test workspace only. Local snapshots,
  `server-*` evidence files, and stale generated artifacts must not substitute for
  the current server state.
- Prefer the real running service path when a component is absent locally, such as
  FreeRADIUS configuration or the Go Engine source.

## Change and safety policy

- Read-only SSH diagnostics may proceed without an extra confirmation.
- For a non-destructive fix, capture the current remote file and diff/backup first,
  then apply the smallest coherent change to the server source of truth and mirror
  the change locally when practical.
- Ask for confirmation before destructive database `UPDATE`/`DELETE`, service
  restart, deployment, migration execution against shared data, or any operation
  with plausible downtime or data loss.
- Never silently reset, discard, overwrite, commit, or deploy unrelated work.
- If the remote source and local checkout differ, report the difference explicitly
  and base the decision on the remote version.

## Mandatory remote-source update gate

- Every implementation must update the original file under
  `/home/ict-sysadmin/cniap-project` before any image build or deployment. A local
  patch, copied evidence file, generated artifact, running container filesystem,
  or Docker image is never the completed implementation.
- Never patch application source inside a running container and never use a Docker
  build as a substitute for updating the authoritative server repository.
- After each source edit, read back the affected remote file and inspect the remote
  `git diff` or staged diff for the exact intended paths. When a local mirror is
  used to prepare a patch, compare or checksum it against the updated remote file.
- Add and run the regression test from the authoritative server checkout. Run type,
  lint, and relevant build validation against that checkout before considering an
  image candidate.
- Build candidates only from a clean worktree created from a commit that contains
  the verified remote-source changes. Do not inject uncommitted application source
  into the build context. A separately reviewed deployment Dockerfile may be copied
  only when its difference is explicitly reported.
- Before building, report the source commit and intended changed paths. Before
  recreating a service or deploying, obtain explicit user confirmation unless the
  user has already authorized that exact deployment operation in the current turn.
- After deployment, verify that the running image corresponds to the committed
  server source, while preserving rollback metadata and unrelated worktree changes.

## Evidence discipline

- Separate confirmed runtime facts from `[HYPOTHESIS]`, `[TECHNICAL ASSUMPTION]`,
  and `[NEEDS VERIFICATION]` conclusions.
- Trace changes end to end across FastAPI, FreeRADIUS, Go, Rust, RabbitMQ/NATS,
  Redis, PostgreSQL/TimescaleDB, RouterOS, and frontend consumers when applicable.
- Add a regression test for every confirmed bug before marking the fix complete.
