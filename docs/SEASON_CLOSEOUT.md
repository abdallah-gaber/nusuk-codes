# 2026 season close-out review

Production stays Active until the owner confirms the final official winner and closure. December 20 is an estimate. No workstream changes the accepted snapshot, local history, production settings or the owner-token apply procedure.

| Order | Work | Review status |
|---|---|---|
| 1 | WhatsApp community channel | Implemented for review |
| 2 | Permanent winners archive | Implemented for review |
| 3 | Localized SEO and freshness | Implemented for review |
| 4 | Optional season feedback | Implemented for review |
| 5 | Measured technical improvements | Implemented for review |
| 6 | Privacy and closure readiness | Planned |

The channel link follows the primary browsing controls in Active mode and the finale introduction in Archived mode. The destination lives in `src/ChannelCta.tsx`. A click records `next_season_channel_click` only through the consent-aware GA4 client. Register event-scoped dimensions `locale`, `season_status` and `cta_placement` for reporting. A click does not establish that someone followed the channel. Revert the retention change to remove the CTA. Creator support and WhatsApp sharing remain separate.

Owner dependencies include review and merge, fresh Search Console inspection evidence, dashboard exports and explicit closure approval. Public submissions, voting, a PWA, notifications, more languages, paid services and automatic publication are deferred.

## Performance evidence

With Node 24.7.0, the accepted 12,598-code release and a fixed shuffle, median time to find the last unseen code across nine measured trials fell from 156.54 ms to 0.74 ms. Nine repeat loads using the unchanged manifest dropped from 18 simulated fetches to 9 and from 9 cache writes (16,339,797 bytes handed to storage) to zero. Median repeat-load time was 20.94 ms before and 18.04 ms after. Reproduce with `node scripts/bench_closeout.mjs 9591663` and `node scripts/bench_closeout.mjs`. These are in-memory operation and CPU measurements. Browser disk and network timings will vary. Both paths still validate the bytes, season, records and checksum. A changed manifest or corrupt cache takes the full load path. Revert the optimization without migrating storage.
