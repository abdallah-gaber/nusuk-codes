# Technical SEO maintenance

## Locale URLs

`/ar/`, `/en/`, `/id/`, and `/ur/` are the canonical URLs. The non-slash and `/{locale}/index.html` forms also open the language named in the URL, even with conflicting saved and browser preferences. Direct visits keep their original path, query and fragment. The native header selector and visible footer language links use the same language switch. Activating either in the current tab preserves the query and fragment and updates the page to the selected locale.

## Deferred root canonical conflict

On November 30, 2026, production `/` returned HTTP 200 with Arabic HTML byte-identical to `/ar/` and declared `/ar/` canonical. When tested with English browser preferences, JavaScript rendered the same English experience as a direct visit to `/en/`, changed the canonical to `/en/` and used `history.replaceState` to update the address without a second document request. Direct `/en/` visits had a stable self-canonical. The same English render was reproduced with a simulated smartphone Googlebot user agent. The root behavior predates the finale, and `/` remains the `x-default` entry. [Google’s canonical guidance for JavaScript](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)

Search Console inspection results collected on November 30, 2026 show consolidation confined to the root and English pair.

| URL | Index status | User-declared canonical | Google-selected canonical |
| --- | --- | --- | --- |
| `/` | Indexed | `/en/` | `/` |
| `/en/` | Not independently indexed | `/en/` | `/` |
| `/ar/` | Indexed | `/ar/` | `/ar/` |
| `/id/` | Indexed | `/id/` | `/id/` |
| `/ur/` | Indexed | `/ur/` | `/ur/` |

Googlebot smartphone fetched all five URLs successfully, and crawling and indexing were allowed. The root's declared `/en/` canonical in Search Console matches the English render observed in the browser audit. The stored Google render itself was unavailable for comparison. The November 30 live test of `/en/` passed. The Sitemaps report showed Success with four discovered pages, and the temporary sitemap processing message also appeared on successfully indexed locale pages. [Google’s URL Inspection guidance](https://support.google.com/webmasters/answer/9012289)

Revisit after a fresh indexed crawl if the consolidation persists alongside English searchers landing in the wrong language, a sustained decline in English-query clicks or impressions across `/` and `/en/` together, or incorrect consolidation of additional locales. Compare the indexed and live smartphone renders and check whether a shift in canonical reporting accounts for URL-level changes. If landings and combined visibility remain healthy, retain the current automatic language detection and root architecture. [Search Console performance attribution](https://support.google.com/webmasters/answer/7042828)

## Verification

The local Chrome suite serves the built HTML with the repository’s rewrites. It tests all 24 combinations of four locales, three URL forms and two season modes using conflicting saved and browser preferences. It checks the full campaign URL, static and rendered head metadata, visible locale anchors and keyboard navigation. Browser requests are intercepted locally.

```sh
npm run lint
npm run typecheck
npm test
NUSUK_SEASON_STATUS=active VERCEL_ENV=production npm run build
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node --test scripts/qa_season.mjs
```

- [Active English desktop footer with keyboard focus](qa/technical-seo/active-en-footer.png)
- [Archived Arabic mobile footer in dark mode with keyboard focus](qa/technical-seo/archived-ar-footer.png)

## Deferred root and English canonical investigation

The owner confirms the root and English canonical mismatch. The recorded URL Inspection evidence above shows Google selecting `/` for `/en/` while `/en/` declares itself. The static Arabic canonical on the root and the post-JavaScript locale canonical are separate observations. Keep the investigation separate from this release. Root language selection, explicit locale aliases, homepage canonicals and the root `x-default` stay as shipped after PR #41. The sitemap and routing additions in this release serve the new season-specific winners pages.

For the separate investigation, retain the existing Search Console evidence. Compare the latest indexed smartphone render and live inspection for `/` and `/en/` with the submitted sitemap and English landing traffic before proposing a fix. Record the crawl date, user-declared and Google-selected canonical, and indexing reason. Investigate the other locale URLs only if there is evidence of wider consolidation.

The freshness notice uses the manifest generation time for the published snapshot. The CDN deployment timestamp is not recorded there. Each observation date identifies when the project observed that code. Neither timestamp establishes redemption validity.
