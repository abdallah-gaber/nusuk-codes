# 2026 season close-out handoff

Production is Active. December 20 is an estimate. Archiving requires the owner's confirmation of the final official winner and explicit closure approval.

## Review order and evidence

| PR | Review | Preview | Screenshots |
|---|---|---|---|
| [#55](https://github.com/abdallah-gaber/nusuk-codes/pull/55) | WhatsApp channel | [Active](https://nusuk-codes-git-closeout-01-whatsapp-abdallah-gabers-projects.vercel.app) | [Arabic mobile and English desktop, both modes](qa/closeout-channel/) |
| [#56](https://github.com/abdallah-gaber/nusuk-codes/pull/56) | Permanent winners archive | [2026 winners](https://nusuk-codes-git-closeout-02-winners-abdallah-gabers-projects.vercel.app/en/winners/2026/) | [Arabic mobile and English desktop](qa/closeout-winners/) |
| [#57](https://github.com/abdallah-gaber/nusuk-codes/pull/57) | Localized search and freshness | [Active](https://nusuk-codes-git-closeout-03-freshness-abdallah-gabers-projects.vercel.app) | [Arabic mobile and English desktop](qa/closeout-freshness/) |
| [#58](https://github.com/abdallah-gaber/nusuk-codes/pull/58) | Optional season feedback | [Active](https://nusuk-codes-git-closeout-04-feedback-abdallah-gabers-projects.vercel.app) | [Arabic mobile and English desktop](qa/closeout-feedback/) |
| [#59](https://github.com/abdallah-gaber/nusuk-codes/pull/59) | Navigation and cache performance | [Active](https://nusuk-codes-git-closeout-05-per-8849b8-abdallah-gabers-projects.vercel.app) | See benchmark below |
| [Workstream 6 PR](https://github.com/abdallah-gaber/nusuk-codes/pulls?q=is%3Apr+head%3Acloseout%2F06-readiness) | Privacy, exports and closure readiness | Open the Vercel Preview on the PR | [Archived Arabic mobile and English desktop](qa/closeout-closure/) |

GitHub Actions and Vercel passed for #55–#59 at their original review heads. Preview builds run Active with production-only GA4 collection disabled. The Archived screenshots come from local production-mode builds with outbound requests intercepted. Arabic, English, Indonesian and Urdu were exercised at 390px and 1280px, in light and dark, with default and reduced motion. The archive matrix verified the permanent pages, official channel link, locale direction, canonical and sitemap. Four Active → Archived → Active checks verified local history, current code and consent preservation. The reviewed candidate used winner 39. Repeat final verification against the dataset selected for closure.

## Sequential squash and rebase

1. Fetch current `main` and every remaining PR head. Record their exact SHAs and existing PR bases, and keep local backup refs for those heads. Coordinate branch rewrites with anyone reviewing or updating those branches.
2. Begin with #55. Review the diff against current `main`, incorporate new `main` commits where necessary, rerun affected checks, and confirm the Vercel production environment still builds Active. Only the owner decides whether to squash merge into `main`. Keep the merged head branch until its child has been retargeted and the remaining stack is stable.
3. Immediately after each squash, fetch again. The squash commit has a new identity. For the next PR, replay only its original patch range, from the saved old parent tip (exclusive) to the saved old child tip (inclusive), onto fresh `origin/main`. Rebuild each remaining descendant in order by replaying its old parent-to-child range onto its newly rebuilt parent. A temporary branch per PR makes the rebuilt chain reviewable before publishing.
4. Compare each old and new patch series with `git range-diff old-parent..old-child new-parent..new-child`. Check that upcoming diffs show only their own workstream. Keep the latest verified winner rows and production snapshot from `origin/main`; these close-out changes do not edit either dataset. If conflict resolution is needed, review it and run winner validation. Keep normal winner updates flowing through their existing PRs.
5. Update the review branches with explicit `--force-with-lease=refs/heads/BRANCH:OLD_REMOTE_SHA` values from step 1. An atomic push can update the rebuilt chain together when supported. Stop on a rejected lease, fetch the new work and repeat from current refs. Retarget only the next PR to `main` and verify all other bases. Repeat review on the new heads, including GitHub Actions and Vercel previews. Prior green checks apply to earlier commits. Then repeat in order through Workstream 6. If new winners land during review, repeat the fetch and scope check before the next merge.

Example after squash-merging #55, using the worktree for the first child. Save the old tips before the squash and repeat the same operation for descendants against their rebuilt parents.

```sh
git fetch origin main
git switch -c restack/02 OLD_02_SHA
git rebase --onto origin/main OLD_01_SHA
git range-diff OLD_01_SHA..OLD_02_SHA origin/main..HEAD
```

A plain rebase through the original stack can replay already-squashed commits. A lease protects newer remote edits. Repo permissions and review may require owner involvement for retargeting, rewriting or merging.

## Owner actions and acceptance

- Confirm the WhatsApp destination and capture a baseline follower count. Register the GA4 event-scoped dimensions in [the event catalog](GROWTH_AND_ANALYTICS.md#season-feedback-and-retention) before release, then observe the channel event and survey event in the production property from a consented session. The survey confirms queueing. Actual receipt depends on GA4 transport and browser settings.
- Export available data now and repeat after closure using the [analytics runbook and report template](SEASON_ANALYTICS_EXPORT.md). Pending evidence includes fresh [Search Console inspections](TECHNICAL_SEO.md#december-close-out-review), GA4 receipt and dashboard coverage where available. Exports can have partial historical coverage.
- Review Cloudflare Web Analytics for the public hostname. The live beacon ran independently of the Google consent setting. The readiness PR discloses that behavior. The owner can export first and then decide whether to keep collection enabled or disable it for this hostname. Check the live privacy text and network activity after that decision.
- On the live Active release, verify Copy and Next in the initial mobile viewport, no history reset, creator support, the WhatsApp link, and the permanent archive routes. Check each locale and compare the snapshot hash against the accepted release. Use the optional [WhatsApp draft command](WINNERS.md#optional-whatsapp-announcement-draft) for verified winner posts.
- After explicit closure approval, record a healthy Active deployment ID and the final reviewed winners commit. Follow the [season activation and rollback procedure](SEASONS.md#owner-procedure-for-archiving-the-current-season). If the new deployment fails acceptance, restore the saved Active deployment, ensure the production build variable is Active for future deploys, and verify with the same browser profile. The archive, consent and dashboard smoke tests still need a production pass at the appropriate release.
- Deferred scope includes public submissions, voting, installation, notifications, additional languages, paid services and automatic publication. Future editions need separate archive datasets and paths. Keep this 2026 dataset and its permanent URLs.

## Performance evidence

With Node 24.7.0, the accepted 12,598-code release and a fixed shuffle, median time to find the last unseen code across nine measured trials fell from 156.54 ms to 0.74 ms. Nine repeat loads using the unchanged manifest dropped from 18 simulated fetches to 9 and from 9 cache writes (16,339,797 bytes handed to storage) to zero. Median repeat-load time was 20.94 ms before and 18.04 ms after. Reproduce with `node scripts/bench_closeout.mjs 9591663` and `node scripts/bench_closeout.mjs`. These are in-memory operation and CPU measurements. Browser disk and network timings will vary. Both paths still validate the bytes, season, records and checksum. A changed manifest or corrupt cache takes the full load path. Revert the optimization without migrating storage.

## Targeted UX follow-up

Review [the paired archive screenshots and Active controls](qa/closeout-refinement/) before merging this follow-up on top of Workstream 6. Its preview is Active. Local Archived captures compare the same language, theme and viewport on the finale homepage and the permanent winners page. The archive list remains available to visitors with JavaScript disabled.

- From a fresh session at mobile width, confirm that Copy and Next are in the first viewport and the channel link is immediately below the browser. The freshness section should show the snapshot creation date, an age label when stale and a link to individual observation dates.
- Copy two different codes, or open two different codes in Nusuk, then check the compact survey prompt. Verify that it starts collapsed, remains optional and can be dismissed. In the Archived homepage, use any two of the winners link, historical-codes link or progress panel to reveal it.
- In a consented production session after release, check the `season_feedback_prompt_view`, `season_feedback_prompt_open` and `season_feedback_prompt_dismiss` events, the existing `season_feedback` submission event, and the existing `next_season_channel_click` event. Use fresh or separate sessions for submit and dismiss. Repeat with consent declined to check that these events are absent. Owner registration for the earlier close-out stack remains in the [GA4 event catalog](GROWTH_AND_ANALYTICS.md#season-feedback-and-retention). This follow-up requires no new custom dimensions.
- Review the country counts against the official winner records with known country details. Repeat closure acceptance against the final reviewed dataset and save the healthy Active deployment for rollback. This follow-up uses the same owner approval for closure and production settings.

### Compact safety note and country summary

Review the [mobile before-and-after captures and archived country summaries](qa/closeout-compact/). Open the Important note with the keyboard and check that its disclosure and source link are readable. The standalone freshness link also leads to the sources. Check the country counts on both archive surfaces against the same reviewed winner data, then verify the official list with JavaScript disabled. Country bars scale to the highest count, and reduced motion disables their fade. Survey eligibility, event parameters and production closure gates continue to follow the existing handoff.
