# Repository inventory and module map

Inventory based on default-branch trees and README files reviewed for this plan.

## 1. Main repository — khalil203/khalil203
Observed top-level areas include android/, cloud/, desktop/, docs/ and jarvis/, plus GitHub Actions workflows. Its README describes JARVIS as the voice AI brain and installable web app, Android and desktop packaging, cloud workers, and a separate LINKO-X on-device project link.

**Decision:** Use this repository as the integration host. Do not replace the current JARVIS app or release workflows while adding LINKO X incrementally.

## 2. JARVIS Cloud — khalil203/jarvis-cloud
Observed content includes GitHub Actions job/learning workflows, jobs.json, learn.json, scripts and dated knowledge snapshots. The main repository also contains cloud/github-worker with similarly named workflow and script files.

**Decision:** Compare content, history, schedules, secrets and execution behavior before choosing one canonical implementation. Do not enable overlapping schedulers.

## 3. Mark-LVII — khalil203/Mark-LVII
Observed content includes Python entry points and directories for actions, agents, Android, configuration, core, dashboard, GUI, memory, models, plugins, providers and tools. The README identifies the upstream project/author and describes desktop control, voice and plugins. Its checked-in LICENSE is CC BY-NC 4.0.

**Decision:** Do not copy or vendor source into the main repository in this phase. Treat it as an optional personal-use integration candidate. Before code is adapted or redistributed, review licence obligations, attribution, provenance, individual file headers, dependency/model licences and upstream changes. No commercial use is in scope.

## 4. Digital Marketing Tools — khalil203/Digital-Marketing-Tools
The README describes thai-creator-intel with a FastAPI backend, Next.js frontend, migrations, tests, reports, creator/brand records, CRM and consent/data-rights features. README reports seven phases and 89 automated tests. It says demo records are fictional and mock data is disabled automatically in production.

A root LICENSE file was not found during this inventory. This is not evidence that the code is public domain or freely reusable.

**Decision:** Preserve it as a separate specialist application. No source copying until its licence and third-party rights are established. Prefer authenticated API integration with explicit user consent. Keep its database, migrations, auth and creator privacy controls isolated.

## Integration dependency order
1. Main JARVIS host and capability registry.
2. Reconcile cloud jobs with the existing cloud worker.
3. Establish a secure adapter contract for Creator Intelligence.
4. Assess Mark-LVII compatibility and licence boundaries before desktop adapter work.
5. Add unified navigation and cross-module task hand-off after contracts are tested.

## Known unknowns
- API routes, authentication, rate limits and production hosting for Creator Intelligence.
- Full dependency and model licences for Mark-LVII and bundled assets.
- Whether the two cloud worker trees are identical or have diverged.
- Current Cloudflare Pages/Workers bindings, environment variables and deployment triggers.
- Current test/build status across Android, web and desktop.
