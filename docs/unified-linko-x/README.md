# Unified LINKO X — Personal AI Operating System

**Status:** First integration foundation implemented on a draft PR. The capability registry, permission gate, adapter contract, security policy and CI tests now exist in the main repository. The four applications are not yet one deployed executable; companion adapters remain blocked or pending.

## Mission
Unify the user's personal AI experience under one product called **LINKO X**: one interface and orchestration layer, with specialist capabilities behind explicit module boundaries. Personal-use only; no resale, SaaS customers, public multi-tenant access or commercial redistribution.

## Repository roles
| Repository | Role | Integration approach |
|---|---|---|
| khalil203/khalil203 | Main product, JARVIS web/PWA, Android, desktop and cloud foundations | Canonical host |
| khalil203/jarvis-cloud | Scheduled jobs, learning workflow and knowledge snapshots | Canonical cloud worker candidate; nested main-repo copy is incomplete and not an active Actions workflow location |
| khalil203/Mark-LVII | Optional desktop/OS-control capability reference | Blocked pending licence, provenance, dependency and safety review |
| khalil203/Digital-Marketing-Tools | Thai Creator Intelligence specialist application | Blocked pending repository reuse rights and authenticated API; preserve its own backend, database, migrations and auth |

All companion repositories remain intact and independently usable.

## Implemented foundation
- `linko-x/index.html`: mobile-first LINKO X hub with live status labels from the registry.
- `linko-x/capabilities.json`: machine-readable capability and action registry.
- `linko-x/registry.js`: per-action allowlist, required permission checks, blocked-state enforcement and confirmation gates.
- `linko-x/integration-contract.json`: versioned adapter request/response envelope.
- `linko-x/security-policy.json`: default-deny and sensitive-action policy.
- `linko-x/tests/registry.test.mjs`: Node 22 tests.
- `.github/workflows/linko-x.yml`: focused CI workflow.

## Target architecture
- **Experience layer:** one LINKO X entry point for chat, voice, status, tasks and module launch.
- **Orchestrator:** routes requests to approved capabilities; applies permission checks and confirmation gates.
- **Core services:** identity/session, preferences, encrypted memory, task queue, audit history and capability registry.
- **JARVIS capability:** current voice-first assistant, tools, vision and existing web/mobile/desktop experiences.
- **Cloud capability:** scheduled jobs and optional cloud execution; typed allowlisted jobs only. The existing shell runner is blocked.
- **Desktop capability:** optional local bridge for computer and file actions; remains blocked pending licence/safety review.
- **Creator Intelligence capability:** separately deployed specialist app, called through documented authenticated APIs only after rights and API review.

## Non-negotiable safety boundaries
1. No repository is deleted, renamed, made private/public, or overwritten.
2. No production deployment, DNS record, Cloudflare Pages project, secret, database or user data is changed in this integration phase.
3. No API keys, tokens, passwords, private data, face templates or .env values are committed.
4. Computer control, file writes/deletes, messages, purchases, account changes and external publishing require explicit confirmation.
5. Face and biometric data remain local unless the owner explicitly approves a separate secure flow.
6. Every module declares permissions, network access, data handled and failure behavior.
7. Keep rollback paths and verify each stage before proceeding.

## Current implementation state
The capability registry is implemented and tested in isolation. It is not yet wired into the production JARVIS UI. No source code from Mark-LVII or Digital Marketing Tools has been copied. Cloud, desktop and Creator Intelligence adapters are not enabled. No production deployment has been performed.

## Next phases
1. Finish JARVIS web/Android/desktop entry-point and build/test inventory.
2. Harden cloud execution into named, typed, allowlisted jobs; select and activate one canonical worker only after history/schedule review.
3. Complete Mark-LVII provenance/dependency licence review and confirm Creator Intelligence repository reuse rights.
4. Implement authenticated, bounded adapters and health/error handling.
5. Wire the registry into JARVIS, then add unified navigation and task hand-off.
6. Run end-to-end tests, privacy review, device checks, backup and rollback.
7. Deploy only after explicit review; preserve current live URLs until a verified replacement is ready.

## Source repositories
- Main: https://github.com/khalil203/khalil203
- JARVIS Cloud: https://github.com/khalil203/jarvis-cloud
- Mark-LVII: https://github.com/khalil203/Mark-LVII
- Digital Marketing Tools: https://github.com/khalil203/Digital-Marketing-Tools
