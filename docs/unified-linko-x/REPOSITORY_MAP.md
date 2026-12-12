# Repository inventory and module map

Inventory based on default-branch trees and selected source/configuration files reviewed for this plan.

## 1. Main repository — khalil203/khalil203
Observed areas include android/, cloud/, desktop/, docs/ and jarvis/, plus root GitHub Actions workflows. The JARVIS README describes an installable browser app, Android/desktop packages, local-first encrypted brain sync and cloud/device bridges.

**Decision:** Use this repository as the integration host. Keep the existing JARVIS UI and release workflows unchanged while adding LINKO X incrementally.

## 2. JARVIS Cloud — khalil203/jarvis-cloud
The root repository contains two active-location workflow definitions: `.github/workflows/job.yml` (hourly scheduled job dispatcher) and `.github/workflows/learn.yml` (daily learning). It also contains `jobs.json`, `learn.json`, `scripts/due.py` and `scripts/learn.py`.

The nested copy under `khalil203/khalil203/cloud/github-worker` has byte-identical copies of both workflow files, `learn.json`, `scripts/due.py` and `scripts/learn.py` (matching Git blob SHAs checked). However, the nested copy does not contain `jobs.json`, and its `.github/workflows` folder is nested below the repository root, so GitHub Actions will not discover those workflows there.

**Decision:** Treat `khalil203/jarvis-cloud` as the canonical worker candidate because it contains the root workflows and the full job configuration. Treat the nested copy as a stale/incomplete mirror, not a second scheduler. Do not delete or alter either repository as part of this PR. Before enabling any orchestrator adapter, replace arbitrary script execution with named, typed, allowlisted jobs: the GitHub workflow accepts a supplied script and the FastAPI cloud worker exposes a shell runner.

## 3. Mark-LVII — khalil203/Mark-LVII
Observed content includes Python entry points and directories for actions, agents, Android, configuration, core, dashboard, GUI, memory, models, plugins, providers and tools. Its checked-in LICENSE identifies FatihMakes / Mark 58 and declares CC BY-NC 4.0. The README describes desktop control, voice and plugins. The setup script installs OS-specific dependencies and Playwright browsers.

**Decision:** Keep it isolated and blocked from the LINKO X runtime until attribution, repository identity/provenance, file-level notices, dependency/model/plugin licences, upstream sync and command safety are reviewed. CC BY-NC permits qualifying non-commercial use subject to its terms; it does not waive attribution or third-party rights. No commercial use is in scope.

## 4. Digital Marketing Tools — khalil203/Digital-Marketing-Tools
The `thai-creator-intel` app has a FastAPI backend and Next.js frontend. The API entry point mounts creator, brand, relationship, provider, submission, intelligence, campaign, CRM, report, admin and login routers. Its auth module verifies Supabase JWTs and applies role permissions; the security checklist documents RLS, rate limits, audit logs and creator data rights. The README reports 89 automated tests and says the app is not yet deployed; STATUS records remaining owner setup for Render deployment.

A root LICENSE file was not found. This is not evidence that the code is public domain or freely reusable.

**Decision:** Preserve it as a separate specialist application. No source copying or production API connection until repository and third-party reuse rights are established and an authenticated API contract is documented. Keep its database, migrations, auth and creator privacy controls isolated.

## Integration dependency order
1. JARVIS host, versioned capability registry and permission gate.
2. Harden the cloud job execution surface; then connect named jobs and learning status.
3. Establish an authenticated API adapter for Creator Intelligence after licence confirmation and deployment readiness.
4. Assess Mark-LVII compatibility and licence boundaries before desktop adapter work.
5. Add unified navigation and cross-module task hand-off after contracts are tested.

## Remaining unknowns
- Full test/build baseline across Android, web and desktop.
- Mark-LVII file-level notices, bundled model assets, full third-party licence inventory and upstream relationship.
- Creator Intelligence production API URL, final deployment, operator privacy notice and repository reuse rights.
- Cloudflare Pages/Workers bindings, environment variables and deployment triggers.
- Production readiness and secret rotation status of existing JARVIS Cloud endpoints.
