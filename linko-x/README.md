# LINKO X integration foundation

LINKO X is a personal AI system built around the existing K.LINKO JARVIS interface. This folder is the safe integration boundary for the companion projects. It does not vendor their source code or replace their existing deployments.

## Current architecture

- **JARVIS** — primary user interface, voice loop, browser memory and existing device bridge.
- **JARVIS Cloud** — remote jobs and learning workflows. The workflow files and learning configuration in `jarvis-cloud` match the copies under `cloud/github-worker`; keep one scheduler active. The nested workflow directory in the main repo is not itself a root GitHub Actions workflow location.
- **Mark-LVII** — optional desktop capability. Its repository declares CC BY-NC 4.0 and attributes upstream work; keep it isolated until the full dependency, file-notice and provenance audit is complete. Personal-only use does not remove attribution obligations.
- **Thai Creator Intelligence** — specialist marketing application. Keep its Supabase identity, API and database isolated; integrate through a separately authenticated API adapter only after its repository reuse rights and API contract are confirmed.

## Runtime files

- `capabilities.json` — machine-readable capability catalogue and current readiness.
- `integration-contract.json` — versioned request/response envelope for adapters.
- `security-policy.json` — permission defaults and mandatory confirmations.
- `registry.js` — dependency-free capability lookup and invocation gate.
- `tests/registry.test.mjs` — Node built-in tests for the gate.

The registry is a policy boundary, not a remote executor. It deliberately does not fetch URLs, run shell commands, read secrets, or invoke external projects.

## Use

Import `registry.js` from an ES module:

```js
import { listCapabilities, getCapability, authorizeInvocation } from "./registry.js";

const capability = getCapability("jarvis.ui");
const decision = authorizeInvocation("jarvis.ui", {
  action: "chat.send",
  permissions: ["ui.read"],
  confirmed: false
});
```

A denied decision must stop execution. Adapters must independently authenticate their remote service, validate inputs, enforce user identity and log outcomes. Never pass arbitrary shell text through the orchestrator.

Run tests with Node 22+:

```bash
node --test linko-x/tests/registry.test.mjs
```

## Implementation status

This is the first integration foundation, not a claim that all four applications are already one deployed executable. The current JARVIS app remains unchanged. Adapter implementation follows after the API, licence and security gates documented in `docs/unified-linko-x/` are cleared.
