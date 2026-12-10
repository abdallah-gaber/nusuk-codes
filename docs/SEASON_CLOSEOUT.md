# 2026 season close-out handoff

Production is Active. December 20 is an estimate. Archiving requires the owner's confirmation of the final official winner and explicit closure approval.

## Original review stack and evidence

The consolidated release PR is the only integration candidate. PRs #55–#62 and their branches remain open as the review record through acceptance. Review or closing actions on that stack require explicit owner approval.

| PR | Review | Preview | Screenshots |
|---|---|---|---|
| [#55](https://github.com/abdallah-gaber/nusuk-codes/pull/55) | WhatsApp channel | [Active](https://nusuk-codes-git-closeout-01-whatsapp-abdallah-gabers-projects.vercel.app) | [Arabic mobile and English desktop, both modes](qa/closeout-channel/) |
| [#56](https://github.com/abdallah-gaber/nusuk-codes/pull/56) | Permanent winners archive | [2026 winners](https://nusuk-codes-git-closeout-02-winners-abdallah-gabers-projects.vercel.app/en/winners/2026/) | [Arabic mobile and English desktop](qa/closeout-winners/) |
| [#57](https://github.com/abdallah-gaber/nusuk-codes/pull/57) | Localized search and freshness | [Active](https://nusuk-codes-git-closeout-03-freshness-abdallah-gabers-projects.vercel.app) | [Arabic mobile and English desktop](qa/closeout-freshness/) |
| [#58](https://github.com/abdallah-gaber/nusuk-codes/pull/58) | Optional season feedback | [Active](https://nusuk-codes-git-closeout-04-feedback-abdallah-gabers-projects.vercel.app) | [Arabic mobile and English desktop](qa/closeout-feedback/) |
| [#59](https://github.com/abdallah-gaber/nusuk-codes/pull/59) | Navigation and cache performance | [Active](https://nusuk-codes-git-closeout-05-per-8849b8-abdallah-gabers-projects.vercel.app) | See benchmark below |
| [#60](https://github.com/abdallah-gaber/nusuk-codes/pull/60) | Privacy, exports and closure readiness | Open the Vercel Preview on the PR | [Archived Arabic mobile and English desktop](qa/closeout-closure/) |
| [#61](https://github.com/abdallah-gaber/nusuk-codes/pull/61) | Survey, channel, freshness and archive refinements | [Active](https://nusuk-codes-git-closeout-07-ux-6068a8-abdallah-gabers-projects.vercel.app) | [Paired archive and Active screenshots](qa/closeout-refinement/) |
| [#62](https://github.com/abdallah-gaber/nusuk-codes/pull/62) | Compact safety note and country counts | [Active](https://nusuk-codes-git-closeout-08-com-9b663a-abdallah-gabers-projects.vercel.app) | [Mobile before and after, and country summaries](qa/closeout-compact/) |

Original check results apply to their own commit heads. Preview builds run Active with production-only GA4 collection disabled. The Archived screenshots come from local production-mode builds with outbound requests intercepted. Arabic, English, Indonesian and Urdu were exercised at 390px and 1280px, in light and dark, with default and reduced motion. The archive matrix verified the permanent pages, official channel link, locale direction, canonical and sitemap. Four Active → Archived → Active checks verified local history, current code and consent preservation. The reviewed candidate used winner 39. Repeat final verification against the dataset selected for closure.

## Release acceptance

Before approval, use the consolidated PR's Vercel preview and GitHub Actions for its exact head. The initial release base is `b64b9a0`, with verified winner 39 dated December 9. The accepted manifest lists 12,598 codes and SHA-256 `9e603a2c4178fc1699ab0fe6a0124d0ebed99e8dca99a164e0dff6b9eaa480ae`.

- [ ] Confirm GitHub Actions and Vercel checks passed for the proposed release commit. Confirm the diff against current `main` contains only the close-out features and handoff. If a daily winner update lands first, bring it into the release branch, review the new winner and preserve the accepted manifest. Then require fresh checks and preview on that head.
- [ ] Open the Active preview in Arabic, English, Indonesian and Urdu. Check the initial mobile Copy and Next, the Important note and sources, WhatsApp, creator support and freshness labels. Copy two distinct codes and check the optional, dismissible survey prompt.
- [ ] Open each permanent winners page with JavaScript disabled. Confirm the latest reviewed official announcement, winner totals, country counts, self-canonical, language alternates and sitemap entries. Use the [local archived evidence](qa/closeout-compact/) for the separate finale and country summary. Verify the existing winner release command and [optional manual WhatsApp draft](WINNERS.md#optional-whatsapp-announcement-draft) remain available.
- [ ] Before any owner-approved merge, record the last healthy Active deployment ID, commit and manifest hash in Vercel. Confirm the Production season setting is unset or Active. Preserve the existing eight PRs and their review history until the consolidated release is accepted. Keep review decisions on the consolidated PR.
- [ ] After the approved Active release, test a fresh browser and a browser with saved history and a consent choice. Check that the same current code and saved progress remain available, that the accepted manifest hash matches, and that all four archive URLs and the newest winner are live. Confirm the channel destination and capture the follower baseline.
- [ ] The owner has registered all [nine event-scoped GA4 definitions](GROWTH_AND_ANALYTICS.md#registered-ga4-custom-dimensions). Verify event receipt in consented production sessions for the WhatsApp CTA, survey prompt view/open/dismiss and submission. Use separate sessions for dismissal and submission. Verify absence with Google Analytics declined. Preview analytics exposure is limited by the existing production-only controls.
- [ ] Confirm the live privacy disclosure and review the Cloudflare collection choice. Follow the [export runbook](SEASON_ANALYTICS_EXPORT.md) for season analytics. Export gaps and historical coverage remain owner review items.

## Rollback and closure

For an Active release regression, restore the recorded healthy **Active** deployment in Vercel. Confirm the production hostname serves that deployment and verify Copy and Next, snapshot hash, consent and history in the same browser. If a daily winner was added after the rollback target, preserve the newer reviewed winner in Git and republish it on a healthy Active build. For a durable code rollback after merge, open a reviewed revert of the consolidated release commit. Keep later winner changes and the current accepted manifest in place.

Archived mode is a separate owner-approved release after the final official winner is confirmed. Repeat the local Archived checks against that final dataset, record the Active rollback deployment, and follow [season activation and rollback](SEASONS.md#owner-procedure-for-archiving-the-current-season). December 20 is an estimate.

## Deferred

- [Confirmed root and English canonical mismatch](TECHNICAL_SEO.md#deferred-root-and-english-canonical-investigation) stays in a separate SEO investigation.
- The decorative packed-bubble country flag visualization is a separate pre-closure enhancement. This release uses country counts and proportional bars.
- Public submissions, voting, notifications, installation, additional languages, paid services and automatic publication remain out of scope.

## Performance evidence

With Node 24.7.0, the accepted 12,598-code release and a fixed shuffle, median time to find the last unseen code across nine measured trials fell from 156.54 ms to 0.74 ms. Nine repeat loads using the unchanged manifest dropped from 18 simulated fetches to 9 and from 9 cache writes (16,339,797 bytes handed to storage) to zero. Median repeat-load time was 20.94 ms before and 18.04 ms after. Reproduce with `node scripts/bench_closeout.mjs 9591663` and `node scripts/bench_closeout.mjs`. These are in-memory operation and CPU measurements. Browser disk and network timings will vary. Both paths still validate the bytes, season, records and checksum. A changed manifest or corrupt cache takes the full load path. Revert the optimization without migrating storage.

## Targeted UX follow-up

Review [the paired archive screenshots and Active controls](qa/closeout-refinement/) alongside the consolidated Active preview. Local Archived captures compare the same language, theme and viewport on the finale homepage and the permanent winners page. The archive list remains available to visitors with JavaScript disabled.

- From a fresh session at mobile width, confirm that Copy and Next are in the first viewport and the channel link is immediately below the browser. The freshness section should show the snapshot creation date, an age label when stale and a link to individual observation dates.
- Copy two different codes, or open two different codes in Nusuk, then check the compact survey prompt. Verify that it starts collapsed, remains optional and can be dismissed. In the Archived homepage, use any two of the winners link, historical-codes link or progress panel to reveal it.
- In a consented production session after release, check the `season_feedback_prompt_view`, `season_feedback_prompt_open` and `season_feedback_prompt_dismiss` events, the existing `season_feedback` submission event, and the existing `next_season_channel_click` event. Use fresh or separate sessions for submit and dismiss. Repeat with consent declined to check that these events are absent. The owner has registered the [existing GA4 custom dimensions](GROWTH_AND_ANALYTICS.md#registered-ga4-custom-dimensions).
- Review the country counts against the official winner records with known country details. Repeat closure acceptance against the final reviewed dataset and save the healthy Active deployment for rollback. This follow-up uses the same owner approval for closure and production settings.

### Compact safety note and country summary

Review the [mobile before-and-after captures and archived country summaries](qa/closeout-compact/). Open the Important note with the keyboard and check that its disclosure and source link are readable. The standalone freshness link also leads to the sources. Check the country counts on both archive surfaces against the same reviewed winner data, then verify the official list with JavaScript disabled. Country bars scale to the highest count, and reduced motion disables their fade. Survey eligibility, event parameters and production closure gates continue to follow the existing handoff.
