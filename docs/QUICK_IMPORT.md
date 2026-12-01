# Quick incremental import and publication

Routine imports and publication require explicit owner approval. Consult [the checked-in manifest](../public/data/manifest.json) for the current release. This workflow is for the existing `2026-11` season and owner policy `community-current-season-v1`.

## Production write authorization

- Agents may collect, normalize, deduplicate, validate, estimate, and perform reader-only dry runs. Hand off the reviewed input and exact apply command, then stop.
- The owner personally runs the production apply and manually enters the fresh confirmation token. Chat approval does not satisfy production write confirmation.
- Agents must never execute production Firestore writes, source `editor.env`, obtain or use editor impersonation credentials, or submit production write tokens. Agents must not use `--confirm`, input callbacks, wrappers, simulated terminal input, or direct SDK calls to satisfy production write authorization. These restrictions also cover retries, recovery writes, moderation, and full-rebuild applies.
- After explicit owner approval, agents may assist with read-only release verification and baseline acceptance. The acceptance token authorizes a CDN check and local baseline update only, with zero Firestore reads or writes.

These mandatory procedures do not independently enforce credential isolation. The CLI verifies that a token matches the current plan. It cannot establish who supplied the token. Keep editor-capable credentials outside the agent's environment. Selecting the reader profile does not isolate editor access if the underlying credential can impersonate both identities. See [AGENTS.md](../AGENTS.md#production-firestore-operations) and the [administration runbook](PHASE2A_ADMIN.md#3-owner-least-privilege-credentials).

## Routine commands

Reader-only planning with the local reader profile:

```sh
npm run codes:update -- --file data/incoming/new-codes.csv --dry-run
```

The owner runs apply in their own authenticated terminal:

```sh
npm run codes:update -- --file data/incoming/new-codes.csv --apply
```

Dry-run is the default. It performs **read-only production lookups**, prints counts and a deterministic `UPDATE 2026-11 <planId>` confirmation, and saves private details. Apply computes a fresh plan and prints its summary. The owner reviews it and types the exact current token **once before any Firestore write**. A stale token fails.

The confirmation covers the bounded import and validated local snapshot/rollback preparation, plus opening a publishing PR by default. It never authorizes merging or production deployment. PR review is the separate release boundary. `--prepare-only` stops at local snapshot preparation without Git commit, push or PR creation.

## One-time local prerequisites (owner must activate later)

1. Review/merge the tooling through the normal approved code-review process first. Use the existing Python virtualenv/dependencies, Node and `gh` login. The owner workflow requires no new API, service-account key, CI credential, or paid service.
2. Keep `admin/config.json` → `updatesEnabled: false`. Quick imports have a separate opt-in, also disabled by default. The owner sets it in their private editor terminal:

   ```sh
   source .admin-work/activation/editor.env
   export NUSUK_ENABLE_QUICK_IMPORT=nusuk-codes
   export NUSUK_QUOTA_HEADROOM="$PWD/.admin-work/quota-headroom.json"
   ```

   The environment opt-in does not edit the tracked kill switch or open a public endpoint. The alternative `quickImportEnabled: true` config flag is intended for deliberately reviewed configuration, not a per-run edit. Production still requires `NUSUK_ENABLE_PRODUCTION=nusuk-codes`, the existing explicit ADC path, approved editor impersonation and an actor. Existing reader credentials work for dry-run only; reader apply is rejected. Never source production credentials for emulator testing.
3. Start automatic PR preparation from **clean, current `main`** in `abdallah-gaber/nusuk-codes`. The CLI checks the exact remote, fetches `origin/main`, requires matching HEAD, and checks local GitHub authentication before prompting/writing. It does not reset, stash or merge operator changes. Keep CSVs outside Git or in ignored `data/incoming/`.
4. Before apply, inspect the Firebase Usage console and confirm Spark with no billing. Write remaining daily document-read/write allowances to the private file below. Subtract already-used operations, including a preceding dry-run; do not assume a new day's full allowance. The attestation must be at most one hour old, and is checked again immediately before writes:

   ```json
   {
     "project": "nusuk-codes",
     "checkedAt": "<actual ISO UTC timestamp from this check>",
     "billingEnabled": false,
     "readsRemaining": 12000,
     "writesRemaining": 8000
   }
   ```

   `--quota-headroom /private/path/quota.json` can replace the environment path. Counts must be integers within Spark's daily ceilings. Apply requires estimated operations **plus 20% headroom** to fit. The file is a manual owner attestation, not an API measurement or quota reservation. We intentionally do not grant Monitoring/billing permissions or query account-wide usage automatically. Other traffic and retries can consume quota; a quota/network failure stops the run. Never enable billing to continue.

For a read-only preview, source `.admin-work/activation/reader.env` instead. Dry-run requires no quick-import opt-in or quota attestation. Do not paste credentials into commands, reports, chat or GitHub Secrets.

## Opt-in append-only publication

Full rebuild remains the default and can be selected explicitly with `--full-rebuild`. Append-only publication keeps the existing lookups, source validation, cross-season conflict checks, atomic bundles, primary-record readback, and final total aggregation. It replaces the final published-set scan with a local merge of verified additions into a trusted public pair and private revision inventory. A successful append reports `fullPublishedQueries: 0`. Append-only accepts an all-new batch or an unchanged, already-published replay. It stops on mixed batches, new evidence for existing codes, or drift. It never switches to full rebuild automatically.

### Baseline and exclusive ownership

The accepted reusable baseline contains **12,598 codes** from [PR #45](https://github.com/abdallah-gaber/nusuk-codes/pull/45). Preserve its private state, validated snapshot, and inventory together. Reuse that baseline for routine appends while continuity holds.

Use one operator, one administrative checkout, and one release at a time. Maintain exclusive control of all Firestore writers and public dataset releases from before the baseline check through acceptance. Use the same ignored `.admin-work` state for later sessions. Between accepted releases the baseline remains reusable while the owner can account for all access and neither Firestore code records nor the published pair have changed outside this workflow. The checkout lock serializes participating commands on this machine. It cannot fence another checkout, an active credential, an owner Console/SDK edit, or an independently deployed or rolled-back asset. Equal counts can miss same-count changes. The owner must establish continuity before attesting it and explicitly invalidate the baseline when continuity is uncertain.

Production `admin import --apply`, `admin review --apply`, full-rebuild Quick Import publication, and confirmed offline `admin promote` / `admin rollback` invalidate the baseline in this checkout before changing state. A pending append blocks those paths until resolved or explicitly invalidated. Invalidate before Console changes, manual corrections, other checkout writes, host rollbacks, or unrelated dataset releases. Missing or changed private evidence, a different checkout or CDN manifest, and live count drift stop the append. Keep each trusted baseline directory and the private append checkpoints in a secure backup. Release acceptance advances the trusted baseline only after the deployed manifest and hash-addressed asset match the staged release.

Use the existing validated private staging folder only if there is independent evidence of Firestore continuity from that release. The public pair and revision inventory alone cannot establish that continuity. For adoption, inspect the offline token first and then repeat with the exact token and `--confirm-owner-exclusive`:

```sh
admin/.venv/bin/python -m admin.append_baseline adopt --input .admin-work/path/to/snapshot --total 12598
```

If recovery requires a separately approved bootstrap, the first command prints the expected document count, hard read cap, and confirmation without connecting. The owner then runs the second command with the reader profile, a fresh Spark headroom file, the exact printed token, and an exclusivity attestation. The scan is one bounded current-season primary-document query. It derives both counts from the same result, compares the validated published projection with the checkout and CDN, and writes only private local state. Use the reviewed expected total and a new output directory for each approved recovery.

```sh
admin/.venv/bin/python -m admin.append_baseline bootstrap \
  --expected-total 12598 --output .admin-work/append-bootstrap-recovery \
  --quota-headroom .admin-work/quota-headroom.json

source .admin-work/activation/reader.env
admin/.venv/bin/python -m admin.append_baseline bootstrap \
  --expected-total 12598 --output .admin-work/append-bootstrap-recovery \
  --quota-headroom .admin-work/quota-headroom.json --confirm-owner-exclusive \
  --confirm 'SCAN APPEND 2026-11 12598 <printed snapshot SHA>'
```

The extra document in the cap distinguishes the expected count from a larger result. A mismatch stops without adopting. This operation is a one-time reconciliation per uninterrupted baseline chain. A new successful append advances the chain using its verified local output, with zero Firestore reads at acceptance. If the baseline is invalidated, establish continuity independently or approve a new bootstrap estimate. Invalidation keeps the private evidence. The owner previews the command without `--confirm`, then uses the exact token:

```sh
admin/.venv/bin/python -m admin.append_baseline invalidate \
  --confirm-owner-exclusive --confirm 'INVALIDATE APPEND 2026-11'
```

### Routine append commands for the Active season

Production remains **Active** until both the final winner announcement, expected **December 20, 2026**, and explicit owner approval to archive. Verify the mode on the live production site before choosing `--season-status`. Active pages show Copy and Next controls and the winners banner. The CLI flag records the verified presentation mode in the plan and confirmation token. It does not change the frontend, winners, Vercel environment, or season ID. Historical command examples and execution records describe their own runs. [Season operations](SEASONS.md#owner-procedure-for-archiving-the-current-season)

Prepare a new private CSV at `data/incoming/new-codes.csv` with one row per distinct supported sighting and genuine canonical `source_url` values. Keep the original input and reconciliation intact, and preserve real observation dates when known. Agents may estimate and run the following reader-only dry run after the owner establishes the exclusive window:

```sh
npm run codes:update -- --append-only --estimate \
  --file data/incoming/new-codes.csv

source .admin-work/activation/reader.env
npm run codes:update -- --production --project nusuk-codes --append-only --dry-run \
  --season-status active --confirm-owner-exclusive \
  --file data/incoming/new-codes.csv
```

After reviewing the input, the owner personally runs apply from clean current `main` in their private terminal with the accepted baseline in the same checkout. The owner checks the fresh plan and manually enters the displayed `APPEND 2026-11 ACTIVE …` token:

```sh
source .admin-work/activation/editor.env
export NUSUK_ENABLE_QUICK_IMPORT=nusuk-codes
npm run codes:update -- --production --project nusuk-codes --append-only --apply \
  --season-status active --confirm-owner-exclusive \
  --quota-headroom .admin-work/quota-headroom.json \
  --file data/incoming/new-codes.csv
```

The existing GitHub PR workflow remains in place. Before approving the release, confirm the exclusive window is still intact and no competing dataset release or rollback has occurred. Keep that window through release acceptance. After explicit owner approval, the owner or an assisting agent can verify the live CDN and accept the baseline in the same checkout with the released pair checked out:

```sh
admin/.venv/bin/python -m admin.append_baseline accept
admin/.venv/bin/python -m admin.append_baseline accept \
  --confirm-owner-exclusive --confirm 'ACCEPT APPEND 2026-11 <released snapshot SHA>'
```

Acceptance performs the manifest-and-asset CDN check itself. It performs zero Firestore operations. After acceptance, the next append uses the new baseline automatically.

### Recovery and quota

The fixed pending checkpoint records the original atomic batch boundaries, exact primary payloads, source evidence, actor, and target season status before the first write. If a write failed or its response was lost and the checkout and live CDN still serve the old pair, prepare a fresh plan with `--resume-append` and the exact original CSV, observation timestamp, actor, and target season status. The owner personally runs recovery apply and manually enters the new `RESUME APPEND 2026-11 …` token. Resume rechecks conflicts, source payloads and exact primary records. It accepts only complete original batches and creates only the missing batches. If local promotion succeeded but PR setup or deployment failed, resume the release from the staged pair and retained archive without Firestore. A stale or abandoned release requires explicit invalidation and a separate reconciliation decision. Only clear a stale local lock after checking the writer process has stopped.

| Illustrative estimate at a 12,490-code baseline, assuming 110 new codes and one valid sighting each | Read units | Document writes |
| --- | ---: | ---: |
| Offline estimate | 0 | 0 |
| Bootstrap at the last observed 12,490 total, cap 12,491 | 12,490 | 0 |
| Append dry-run | 144 | 0 |
| Append apply, including fresh preflight | 267 | 330 |
| Recovery | fresh preflight + 110 touched reads + final count | only uncommitted bundles |
| Reviewed release, CDN verification, baseline acceptance | 0 | 0 |
| Full rebuild apply for the same input | 12,867 | 330 |

Preflight budgets 110 path lookups, 8 empty conflict-query minimums and 26 count aggregation units. Apply adds 110 primary readbacks and 13 units for the final count. Resume also reads existing-code source paths and the populated conflict queries, so review its separate printed estimate. The CLI prints an offline all-new estimate and a conservative preflight budget before append Firestore operations. It prints the refined estimate before confirmation. Preserve all distinct validated evidence. In this example, 138 distinct sightings would increase the estimate to 358 writes. These are planning estimates.

For an explicitly approved full rebuild, resolve or invalidate pending append state, run `codes:update --full-rebuild --dry-run` with the approved input, and review the separate estimate. The owner runs apply with a fresh quota attestation and manually enters the exact `UPDATE` token. Moderation or intentional removals use the separate reviewed snapshot and promotion workflow. The append mode never starts either scan on its own.

## CSV and policy

Required UTF-8 columns: `code,source_url`. Optional: `season,discovered_at,source_date`. Existing Facebook extractor CSVs are accepted; CSV status fields cannot grant approval. Preserve `NG-` followed by eight exact-case alphanumeric characters; official Nusuk referral URLs are parsed by the existing validator. Only the existing allowlisted HTTPS source hosts are accepted; URLs are never fetched.

Instagram provenance accepts only canonical `https://www.instagram.com/p/<shortcode>/` URLs (1–64 ASCII letters, digits, underscores or hyphens). The original URL/casing is retained; do not replace or invent evidence to pass validation. Profiles, direct/stories/reel routes, tracking queries, fragments, credentials, explicit ports and alternate/lookalike hosts are not accepted by this narrow policy. Syntax does not establish that the post is publicly accessible, current-season or verified. Public snapshots expose only `instagram.com` using the existing schema. Missing dates follow the existing workflow-receipt fallback, never a fabricated Instagram publication/extraction date.

Every new code gets one primary document, its distinct source documents (up to 20) and one minimal audit in **the same atomic batch**, all create-if-absent. It starts published for community display, revision 1, with the policy, syntax and season-attribution flags. It remains `community_submitted_unverified` and `redemptionVerified: false`; independent source/season-review flags remain false. Format and owner-attributed season are not redemption verification.

Every existing **code document** is untouched, including pending/hidden/invalid records: no parent write, status/revision change, primary provenance overwrite or extra review audit. Missing incoming source sightings are appended automatically as create-only source subdocuments; existing source records are never overwritten. Source identity is the existing hash of exact URL, observation timestamp and optional publication date, so replaying the same saved input creates zero additional records. Distinct evidence within duplicate rows is preserved for both new and existing codes. Case variants are flagged and block apply rather than being merged. Cross-season exact matches, wrong-season CSV rows, legacy IDs, invalid rows and count/cap drift block publication.

Use actual `discovered_at` values or `--observed-at` when known. Otherwise the first local receipt time is saved once per exact file SHA and reused, explicitly as **workflow observation**, never a Facebook publication/extraction time. Reusing the same file with a different fallback timestamp is rejected. Input bytes and metadata are retained privately, making retries stable.

## What one run does

1. Validate the CSV and local manifest/hash pair. Look up only incoming canonical IDs in **100-document BatchGet RPCs**. Check exact and normalized incoming values using bounded **30-value queries**, across seasons for conflicts. Normalized lookup only flags case variants; identity always uses exact case. Batch-read only the exact incoming source IDs for existing codes (100 references per RPC), never their whole source history. Use two count aggregations for existing total/published counts.
2. Save an affected-ID checkpoint: existence, revision, status and primary-record fingerprint, plus presence/fingerprints of targeted source records. No source/audit collection export. The token binds the CSV SHA, checkpoint, counts, observation fallback, policy and current snapshot SHA.
3. After confirmation, create new code/source/audit bundles in sequential atomic batches of **at most 250 writes** (83 codes per batch with one source each). Existing-code sightings use separate atomic create-only batches of at most 250 source writes, with parent fingerprints checked before and after appending. No parent update/set is used. API concurrency is one; all RPCs have deadlines and automatic SDK retries are disabled. `create` preconditions prevent overwriting a record if another operator wins a race.
4. Verify appended source IDs and batch-read touched primary records; require unchanged existing code documents and exact created records. Check the final total via one aggregation. Read **published primary snapshot fields only once**, capped at the validated `maxExportRecords` setting (15,000 codes by default), with no source/audit subcollection scans. Require the planned published total.
5. Build the complete sorted, content-hashed snapshot using the existing schema, byte budgets, checksum and actual publication inventory. Existing CDN entries must be byte-equivalent as entries; no automatic removals or changed provenance. Separate moderation publishing must handle hiding/removals first. A failed check leaves the prior manifest active.
6. Archive the previous manifest, retain old immutable assets, and replace the local manifest **last** under the existing publication lock. Never stage `publication.json`, input CSVs, checkpoints, credentials or `.admin-work` in Git.
7. Default production apply commits only the public manifest/new asset/previous-manifest archive on a new `codes/...` branch and opens a PR via `gh`. No force push, merge, protection bypass or deploy command exists. Existing CI validates the PR; configured Vercel preview builds may run on the branch. **The owner reviews and approves any merge/production deployment.**

An identical replay with all incoming sources present and a published count matching the current CDN pair is a no-op: no writes, snapshot query, local promotion or PR. If a prior partial run left newly published Firestore records ahead of the CDN, replay finishes the complete snapshot without re-creating those codes/audits. A source-only update verifies the append and parent documents, then keeps the current CDN pair without snapshot generation or a publishing PR.

## Failures and safe retry

All private evidence is in `.admin-work/quick-import/<exact-input-sha>/attempt-####/`: plan, checkpoint, result and (when generated) actual staged snapshot. The original CSV and persistent observation metadata sit alongside attempts. Existing files are retained; a local lock prevents two quick-import sessions. Do not remove a stale lock until checking that its operator process has stopped.

On a batch error, the first failed/ambiguous batch stops further writes. `result.json` identifies confirmed batches and uncertain code IDs / `uncertainSourcePaths`. A lost commit response may mean that entire batch succeeded. Fix the specific credential/network/quota issue, refresh quota headroom, and rerun the **same unchanged CSV** with a fresh confirmation. Targeted lookups recognize already-created documents; there is no destructive rollback, blind overwrite, unbounded retry or repeated full export. Do not publish the partial result manually. No later write is scheduled in the background.

If post-verification or snapshot generation fails, existing Firestore creates can remain published but the live CDN is unchanged. Re-plan and investigate the reported IDs/counts; do not force a count or bypass preservation. For historical/legacy data anomalies use the full reconciliation runbook separately.

If PR preparation fails, the validated local pair and previous snapshot remain. Inspect the current Git branch/status and the private result; finish only the missing Git/PR step. Do not repeat Firestore work just because `gh` or a push failed. A local failure after a manifest switch does not change production; review/restore the retained pair rather than assuming remote deployment happened.

Emergency stop: interrupt the operator, set `NUSUK_DISABLE_ADMIN_UPDATES=1` for new quick sessions, unset `NUSUK_ENABLE_QUICK_IMPORT`, leave both config flags false, and unset production credential environment settings. Revoke impersonation access only if compromised. No scheduled worker or public admin API exists.

## Release verification and rollback

After the owner merges the reviewed PR and the existing Vercel deployment succeeds, run **one** canonical CDN check from that release checkout:

```sh
npm run codes:verify-live
```

It fetches the production manifest and its asset once, requires the reviewed local manifest, then checks season/schema, exact distinct count, public-only entry fields, byte limits and SHA-256. It performs zero Firestore operations. If it fails because the deployment/cache is still old or a real integrity mismatch exists, inspect that specific failure; do not rerun imports, full backups or all test suites. Check the app loads after an approved release as needed.

For rollback, prefer the previous complete Vercel deployment. Alternatively use the existing offline confirmed rollback with the archived manifest from `result.json` and the **actual current** checksum:

```sh
npm run admin -- rollback --input snapshots/history/<previous-manifest-hash>.manifest.json \
  --expect-current '<current snapshot SHA>' --confirm 'ROLLBACK <previous snapshot SHA>'
```

Review/commit/deploy the restored pair through a separately approved PR. This does not delete imported records, source evidence, audits or local visitor history. Cached offline feeds cannot guarantee instant revocation.

## Periodic backup: separate operation

Keep full backups for emergencies/migrations; run a deliberate periodic backup (for example weekly, and before schema/legacy migrations), **not once per routine import**. Check remaining read headroom first. With the existing reader identity, use a new private filename:

```sh
npm run admin -- export --production --project nusuk-codes --with-evidence \
  --read-budget 20000 --output .admin-work/backups/<timestamp>.json
```

Default evidence-export budget remains 5,000; the new explicit bounded override supports up to 20,000 reads for periodic backups after the dataset grows. No truncated export is saved. The configured 15,000-code and 100-evidence-record-per-code limits apply; stop and review capacity if reached. At 3,540 codes with one source/audit each, about 10,620 reads plus the existing extra sightings are needed. Full exports are still sequential and deliberately separate from the fast path. Copy completed backups securely outside the checkout under the owner's retention policy. `admin reconcile --input <backup>` remains available for migrations/emergencies, not a mandatory routine scan. No paid/managed backup service is enabled.

## Publication capacity

`maxExportRecords` defaults to 15,000 and is passed from validated configuration to the published-only snapshot query. Each incoming CSV remains limited to 2,000 distinct codes; quota headroom, confirmation gates, batching and rollback remain unchanged. Snapshot validation still enforces 4,000,000 raw bytes and 250,000 gzip bytes.

An offline projection on 2026-11-02 combined the checked-in 4,789-code snapshot with 1,230 exact-new candidates from local `nusuk-google-batch-3-clean.csv`: **6,019 records, 712,289 raw bytes, 45,755 gzip bytes**. Every existing entry was preserved, with zero removals; all entries remain community-unverified. This is a size projection, not a production import or approval of the incoming candidates.

## Operation estimates

Assumptions: current total/published count **1,540**, incoming codes all valid/new, one source each, no conflicts or retries. Includes one apply preflight, touched-record verification, post-count and one complete published query. Query empty minimums and count aggregation reads are included. These are estimates, not measured billing counters or reserved capacity.

| Incoming | Apply reads | Apply writes | Optional preceding dry-run reads | Reads including that dry-run | Required apply read/write headroom (20% margin) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 500 | 3,081 | 1,500 | 538 | 3,619 | 3,698 / 1,800 |
| 2,000 | 7,682 | 6,000 | 2,138 | 9,820 | 9,219 / 7,200 |

For N all-new codes and existing P=1,540, apply reads are approximately `3N + P + 2*ceil(N/30) + 2*ceil(P/1000) + ceil((P+N)/1000)`. Writes are `2N + source-document-count` (3N with one source). Additional existing/cross-season matches add targeted lookup reads. For E incoming existing-code source IDs and S missing sightings, add E preflight reads, S post-append source reads, affected-parent prechecks and S source writes. A source-only update also verifies touched parents and the total count, but skips the snapshot. Extra distinct new-code sources add writes. Re-importing existing codes costs **zero writes** and, when no snapshot change is needed, only preflight reads. PR creation, CDN checks and visitor browsing cost zero Firestore operations. Stop on any exhausted quota; do not attach billing.

See [the illustrative offline dry-run report](examples/quick-import-dry-run.json) and the existing [administration runbook](PHASE2A_ADMIN.md).

## Safeguards retained and deliberately relaxed

Retained: deny-all public rules, existing least-privilege IAM/keyless local credentials, no public SDK/API, explicit production gates and one exact write confirmation, exact-case deterministic IDs, source validation/provenance, redemption-unverified status, bounded RPCs/writes, atomic create preconditions, immutable audits, fail-stop replay, touched-record/count checks, complete validated snapshots, additive-only routine publishing, previous assets/manifest rollback, reviewed PRs and owner-controlled deployment. No new credentials enter CI; read-only PR validation remains unchanged.

Relaxed for this owner-approved policy: no per-code human display review for **new** eligible community codes; no full source/audit export/reconciliation during routine imports; one post-import snapshot pass instead of repeated exports and integrity scans; existing code documents remain unchanged while missing source children are appended idempotently. Periodic full backups and separate moderation remain available. No claim of redemption, source eligibility or complete Facebook extraction is added.
