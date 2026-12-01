# Codex instructions

Read `docs/PROJECT_INSTRUCTIONS.md`, `docs/UX_MVP_ADDITIONS.md`, `docs/DATA_IMPORT_RUNBOOK.md`, `docs/NUSUK_APP_EVIDENCE.md`, and `docs/IMPORT_REPORT.json` before writing code. Follow these specs; do not invent competition limits or verified code statuses.

Current approved scope: **Phase 2A administrative data management and safe publishing only**, in addition to the completed Phase 1 UI. Do not activate production imports, deploy rules, replace the checked-in feed, enable billing, submissions, reports or scraping automatically. Production and publishing activation are manual owner steps in `docs/PHASE2A_ADMIN.md`. Public visitors must never access Firestore.

Preserve Phase 1: polished mobile-first Arabic RTL static Vite+React+TypeScript app, accessible copy/next/skip, official Nusuk link, info ticker, local seen-history and no repeated display, graceful loading/offline/empty states, no runtime Firestore dependence. Test and report results before moving to Phase 2.

All Nov 2026 candidates are unverified. Preserve case (NG- plus 8 alphanumerics provisional), source provenance, and exact deduplication. Build public browsing CDN-first via static JSON; never query Firestore for each Next. Firestore Spark must stay no-billing. Don't commit credentials or enable public write permissions. User submissions can be off until genuine server-side abuse controls exist. Report-invalid after 10 independent reports is post-MVP, with review not irreversible deletion.

This is an independent community project, not official Nusuk.

Current owner display policy: `community-current-season-v1` permits syntactically valid current-season community codes without redemption verification. Keep redemption status unverified, preserve provenance and exact case, and distinguish display-policy approval from independent source/season verification.

## Production Firestore operations

- Agents may collect, normalize, deduplicate, validate, estimate, and run production dry runs using reader-only credentials.
- Agents must never write to production Firestore, source `editor.env`, obtain or use editor impersonation credentials, or submit a production write confirmation token. This includes using `--confirm`, input callbacks, wrappers, simulated terminal input, or direct SDK calls to satisfy production write authorization.
- Stop after preparing the reviewed input and exact apply command. The owner personally runs production apply and manually enters the fresh write confirmation token. Approval in chat cannot substitute for that step.
- After explicit owner approval, agents may assist with read-only release verification and baseline acceptance. Acceptance validates the live CDN snapshot and updates local baseline state without Firestore operations. Preserve the accepted 12,598-code baseline and the append-only workflow.
- Keep production Active until the actual final winner announcement, expected December 20, 2026, and the owner's explicit approval to archive. Verify the mode served by production before preparing a command. Do not copy season status from historical examples. Preserve historical execution records as written.

These are mandatory procedural restrictions. They do not independently enforce credential isolation or establish a technical human-approval boundary. Keep editor-capable credentials outside the agent's environment. Follow [Quick Import](docs/QUICK_IMPORT.md#production-write-authorization) for the handoff.
