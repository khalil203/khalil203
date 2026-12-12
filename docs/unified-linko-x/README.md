# Unified LINKO X — Personal AI Operating System

**Status:** Architecture and integration plan (Phase 0). No source code from companion repositories has been copied, no original repository has been changed, and no production deployment has been modified.

## Mission
Unify the user's personal AI experience under one product called **LINKO X**: one interface and orchestration layer, with specialist capabilities behind explicit module boundaries. Personal-use only; no resale, SaaS customers, public multi-tenant access or commercial redistribution.

## Repository roles
| Repository | Role | Integration approach |
|---|---|---|
| khalil203/khalil203 | Main product, JARVIS web/PWA, Android, desktop and cloud foundations | Canonical host |
| khalil203/jarvis-cloud | Scheduled jobs, learning workflow and knowledge snapshots | Reconcile with existing cloud/github-worker; avoid duplicate schedulers |
| khalil203/Mark-LVII | Optional desktop/OS-control capability reference | Keep separate pending licence, provenance, dependency and safety review |
| khalil203/Digital-Marketing-Tools | Thai Creator Intelligence specialist application | Keep backend, database, migrations and auth isolated; later use authenticated API |

All companion repositories remain intact and independently usable.

## Target architecture
- **Experience layer:** one LINKO X entry point for chat, voice, status, tasks and module launch.
- **Orchestrator:** routes requests to approved capabilities; applies permission checks and confirmation gates.
- **Core services:** identity/session, preferences, encrypted memory, task queue, audit history and capability registry.
- **JARVIS capability:** current voice-first assistant, tools, vision and existing web/mobile/desktop experiences.
- **Cloud capability:** scheduled jobs and optional cloud execution; opt-in and least-privilege.
- **Desktop capability:** optional local bridge for computer and file actions; no silent command execution.
- **Creator Intelligence capability:** separately deployed specialist app, called through documented authenticated APIs after API/security review.

## Non-negotiable safety boundaries
1. No repository is deleted, renamed, made private/public, or overwritten.
2. No production deployment, DNS record, Cloudflare Pages project, secret, database or user data is changed in Phase 0.
3. No API keys, tokens, passwords, private data, face templates or .env values are committed.
4. Computer control, file writes/deletes, messages, purchases, account changes and external publishing require explicit confirmation.
5. Face and biometric data remain local unless the owner explicitly approves a separate secure flow.
6. Every module declares permissions, network access, data handled and failure behavior.
7. Keep rollback paths and verify each stage before proceeding.

## Current implementation state
This PR documents integration boundaries and a staged plan only. It does not claim that the codebases have already been merged or that a unified executable is ready.

## Next phases
1. Inventory entry points, APIs, dependencies, licences, deployment environments, duplicate jobs and tests.
2. Define a versioned capability manifest, task/event schema, permission model and module adapter interface.
3. Make the existing JARVIS app the first LINKO X experience; reconcile cloud worker duplication.
4. Connect Creator Intelligence through an authenticated API; evaluate desktop integration after licence and safety checks.
5. Add unified navigation/status and task hand-off without collapsing independent databases.
6. Run tests, privacy review, Android/browser/desktop checks, backup and rollback.
7. Deploy only after explicit review; preserve current live URLs until a verified replacement is ready.

## Source repositories
- Main: https://github.com/khalil203/khalil203
- JARVIS Cloud: https://github.com/khalil203/jarvis-cloud
- Mark-LVII: https://github.com/khalil203/Mark-LVII
- Digital Marketing Tools: https://github.com/khalil203/Digital-Marketing-Tools
