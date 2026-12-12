# LINKO X integration roadmap

## Phase 0 — Safe foundation
- [x] Select khalil203/khalil203 as the host repository.
- [x] Preserve all original repositories.
- [x] Record architecture, repository roles and licence/security boundaries.
- [x] Create a dedicated branch and draft pull request.
- [ ] Review and merge after owner review.

## Phase 1 — Technical inventory
- [ ] Complete entry-point and build/test baseline for JARVIS web, Android and desktop.
- [x] Compare the cloud worker's workflow files, learning configuration and core scripts by Git blob SHA.
- [x] Identify the canonical worker candidate: root-level workflows and jobs.json are in khalil203/jarvis-cloud; nested main-repo copy is incomplete and not an active Actions workflow location.
- [x] Inspect Creator Intelligence API router map, JWT authentication, deployment blueprint, status and security checklist.
- [ ] Complete Mark-LVII file-level notice, model asset, dependency licence and upstream provenance audit.
- [ ] Inspect Cloudflare projects and deployment targets read-only.

## Phase 2 — Core interfaces
- [x] Define a versioned capability manifest with explicit per-action permission requirements.
- [x] Define a versioned adapter request/response contract.
- [x] Define default-deny capability states and explicit confirmation requirements.
- [x] Add the first mobile-first LINKO X hub; module status is read from the capability registry.
- [ ] Add adapter health checks, bounded timeouts, retries and failure responses.
- [ ] Define shared memory ownership, encryption, retention, export and deletion semantics.
- [x] Run the committed Node test suite in GitHub Actions; final registry test run passed (6/6).

## Phase 3 — Consolidate JARVIS foundations
- [ ] Harden cloud execution into typed, allowlisted jobs before any LINKO X connection.
- [ ] Choose one canonical cloud worker after reviewing workflow history and enabled state.
- [ ] Avoid duplicate scheduled jobs.
- [ ] Reconcile Android and desktop release workflows without breaking current releases.
- [ ] Add LINKO X branding and module registry to the live JARVIS interface incrementally.
- [ ] Preserve the existing JARVIS web app and public URL until migration is verified.

## Phase 4 — Connect specialist modules
- [ ] Confirm Creator Intelligence repository licence and third-party rights.
- [ ] Deploy and document a least-privilege authenticated API for Creator Intelligence.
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
