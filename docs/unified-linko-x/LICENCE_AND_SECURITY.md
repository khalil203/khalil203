# Licence, privacy and security gates

This checklist is required before code is copied, adapted, deployed or exposed outside the owner's private environment.

## Mark-LVII
The checked-in LICENSE states Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0) and identifies the project as Mark 58 / JARVIS. The README attributes the upstream project to FatihMakes.

For this personal-only project:
- Keep Mark-LVII in its original repository for now.
- Do not remove attribution or licence notices.
- Do not use it commercially or offer it as a paid service.
- Before adapting code, check whether each file is covered by this licence and whether dependencies, model files, Academy plugins or upstream contributions have separate terms.
- Keep provenance records for any code eventually adapted.
- Do not assume the repository owner can relicense upstream material.

## Digital Marketing Tools
A root LICENSE file was not located during the initial inventory. Treat reuse rights as unresolved.
- Do not copy source files into this repository yet.
- Keep its own database and deployment.
- Confirm a licence and third-party notices before code reuse or redistribution.
- Use API integration only after confirming the service owner authorizes it and documenting API terms.

## Secrets and personal data
- Keep credentials in environment variables or a secret manager; never in source, docs, logs or client bundles.
- Never sync raw API keys in JARVIS memory or learning snapshots.
- Encrypt cloud-synced memory; provide export, restore and deletion processes.
- Keep face/biometric data on-device by default.
- Do not transmit creator personal data except through the Creator Intelligence application's approved access controls and consent rules.
- Apply least privilege to GitHub tokens, Cloudflare tokens, local bridge tokens and API keys.
- Require explicit confirmation before destructive file/system actions, sending messages, publishing content or changing external accounts.
- Log security-relevant actions without logging secrets or unnecessary personal content.

## Release gates
- [ ] Licence/provenance review complete for each integrated component.
- [ ] Threat model and permission matrix reviewed.
- [ ] Secrets scan and dependency audit pass.
- [ ] Tests pass for each module and adapter.
- [ ] Backup/restore and rollback tested.
- [ ] Android, browser and desktop permission behavior verified.
- [ ] No production domain, deployment or database changed without owner approval.
