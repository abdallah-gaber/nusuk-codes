# 2026 season analytics export

## Capture and archive

1. Export what is available now, then make a final export after the owner-confirmed close and the reporting lag. If the full period is unavailable, record the first available date and the reason. Preserve prior exports to cover gaps. Use the same confirmed window where supported. Record each tool's reporting time zone, inclusive dates, production hostname filter, export time, and data lag. Label any provisional window explicitly. December 20 is an estimate.
2. Save aggregate exports and screenshots in the owner's restricted season folder. Name files by platform, report, date window and export date. Keep a manifest of coverage, filters, row limits, missing dates and metric definitions. Remove account details, visitor identifiers and sensitive raw referrers before any public summary. Keep the raw exports outside the public repository.
3. Preserve the deployment reference, snapshot hash and count, reviewed winners commit and evidence URLs. Avoid adding platform visitor totals together. Segmented unique visitors are generally not additive, and each platform uses its own coverage and counting rules.

| Source | Owner export | Coverage to record |
|---|---|---|
| Vercel Web Analytics | Open the project → Analytics, choose Production, filter to the public hostname where available, set the season window and save headline visitors and page views plus daily trends. Use each panel's menu to export available page, locale-path, referrer, country and device CSVs. | Capture the dashboard reporting window and panel row cap. Note filtered previews, any quota gaps, and whether the shown totals cover the full window. [Vercel export guide](https://vercel.com/docs/analytics/using-web-analytics) |
| GA4 | Select the production property and web stream. Export traffic acquisition, landing pages, users, returning users where available, engagement and Events. In Explore, export event counts and event-scoped dimensions for code browsing, creator support view/copy/open, WhatsApp clicks and voluntary feedback. Filter creator copy and open to `source=creator`. Use the [event catalog](GROWTH_AND_ANALYTICS.md#ga4-event-catalog) and preserve both the event counts and their coverage window. | GA4 covers consented visits. Annotate the transport fix, release dates, dimension registration, consent coverage, active filters, thresholding and missing historical parameters. If returning-user coverage is limited by session cookies or report availability, label it accordingly. [GA4 exports](https://support.google.com/analytics/answer/9317657) |
| Google Search Console | Use the site property and Performance → Search results. Export clicks, impressions, CTR and position by date, query, page, country and device. Capture the Pages indexing and Sitemaps reports and URL Inspection evidence for the root and four locale URLs. | Note search type, last available date, row limit, withheld queries and Google-selected canonical. Repeat the export after final dates become available. [Search Console export guide](https://support.google.com/webmasters/answer/12919797) |
| Cloudflare | In Web Analytics select the site's host and capture page views, visits and page-performance measures. Export where available or record dated charts and totals. In zone Analytics & Logs, capture requests, cached traffic and bandwidth separately if available. | Record filters, sampling/retention, and periods with beacon collection enabled. Edge request counts, bot traffic and browser visits measure different things. [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/) |
| WhatsApp Channel | In the channel's admin view record the exact follower count shown, local timestamp and channel URL. Save baseline and close-out captures and any follower/post insights the app exposes. Record net change only when both comparable totals are available. | Note rounding, visibility limits, time zone, unavailable historical data and rollout date. If export is unavailable, keep dated screenshots and transcribe only aggregate values. GA4 clicks and Channel follows are separate measures. |

## Production privacy finding

On December 9, 2026, a fresh Chrome session requested the public English homepage with Google Analytics denied. The homepage served HTTP 200 with `server: cloudflare`, a Cloudflare Web Analytics script in the HTML, a GET to `static.cloudflareinsights.com`, and a POST to `/cdn-cgi/rum`. No Google tag or GA collection request was observed during that check. Copy and Next confirmed Active mode and the manifest returned 12,598 codes. The live privacy text disclosed Vercel page views and optional Google Analytics. It omitted the Cloudflare beacon.

Workstream 6 adds the Cloudflare disclosure to all four languages. The owner can review the hostname's automatic Web Analytics setup, export the data, and decide whether to keep it with the disclosure or disable automatic collection for the hostname. Cloudflare dashboard actions are owner-only. If disabled, verify the public HTML and fresh browser network log with GA consent denied, including navigation away, and update the disclosure to match. DNS, proxy and SSL changes are outside this handoff. [Cloudflare Web Analytics FAQ](https://developers.cloudflare.com/web-analytics/faq/)

## Season impact report template

**Season and scope**  
Confirmed dates, reporting cutoff and time zones, host, owner sign-off, release reference, verified source for the dates if available, and gaps affecting the comparison.

| Evidence class | Measures and evidence to fill in |
|---|---|
| Observed traffic and behavior | Vercel visitors and page views, GA4 consented users and returning users where available, Search Console impressions and clicks, Cloudflare performance, and WhatsApp follower totals. Record code-browser events, creator support views/copies/official-link clicks and WhatsApp CTA clicks as interactions. Include source, period, definitions and denominators. |
| Voluntary self-reported outcomes | Valid feedback event count, responses by key outcome, future priorities, and applicable denominators. Describe the effects of consent, repeat limits and self-selection. |
| Verified outcomes | Winner announcements reviewed against official sources, recorded winners and known countries, official source links, validated snapshot count and release identity. Attribute winners or redemptions to this site only when independently documented. |
| Decisions for any future edition | Decision, evidence class, confidence, owner, and what to check before investing. |

Use **unavailable** for missing metrics. Record zero only when the source confirms a zero in the requested window.
