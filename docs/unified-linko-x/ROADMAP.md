# LINKO X integration roadmap

## Phase 0 — Safe foundation (this PR)
- [x] Select khalil203/khalil203 as the host repository.
- [x] Preserve all original repositories.
- [x] Record architecture, repository roles and licence/security boundaries.
- [x] Use a dedicated branch and pull request.
- [ ] Review and merge this documentation PR after owner review.

## Phase 1 — Technical inventory
- [ ] Inspect JARVIS web, Android, desktop and cloud entry points.
- [ ] Compare cloud/github-worker with jarvis-cloud file-by-file and compare workflow schedules.
- [ ] Run available tests/builds and record baselines.
- [ ] Inspect Digital Marketing Tools API routes, auth, hosting, database and tests.
- [ ] Inspect Mark-LVII dependencies, file-level notices, model assets and upstream sync workflow.
- [ ] Inspect Cloudflare projects and GitHub Actions deployment targets read-only.

## Phase 2 — Core interfaces
- [ ] Define a versioned capability manifest.
- [ ] Define a task/event envelope with request ID, origin, capability, permissions, status and audit metadata.
- [ ] Define permission scopes and confirmation requirements.
- [ ] Define adapter health checks, timeouts, retries and failure responses.
- [ ] Define memory ownership, encryption, retention, export and deletion semantics.

## Phase 3 — Consolidate JARVIS foundations
- [ ] Choose one canonical cloud worker after comparing behavior and history.
- [ ] Avoid duplicate scheduled jobs.
- [ ] Reconcile Android and desktop release workflows without breaking current releases.
- [ ] Add LINKO X branding and module registry incrementally.
- [ ] Preserve the existing JARVIS web app and public URL until migration is verified.

## Phase 4 — Connect specialist modules
- [ ] Integrate Creator Intelligence through a documented, authenticated API.
- [ ] Keep creator data and auth inside its existing application.
- [ ] Add Mark-LVII local desktop capabilities only after licence and safety review.
- [ ] Require explicit confirmation for computer control and file mutations.

## Phase 5 — Unified experience and verification
- [ ] Build unified module navigation and task hand-off.
- [ ] Add cross-module status without duplicating private data.
- [ ] Add end-to-end tests for voice → orchestration → module → response.
- [ ] Test offline, expired credentials, provider outage and denied permissions.
- [ ] Test backup, restore, export and deletion.

## Phase 6 — Deployment
- [ ] Review Cloudflare/GitHub deployment configuration.
- [ ] Create a deployment preview first.
- [ ] Verify web, Android and desktop builds.
- [ ] Obtain owner approval before changing production domains, DNS, secrets or live deployments.
- [ ] Keep a documented rollback to the previous working release.
