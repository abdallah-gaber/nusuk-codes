import { renderToStaticMarkup } from "react-dom/server";
import { ChannelCta } from "../ChannelCta";
import { SeasonEmblem, SeasonStats } from "../SeasonHeroDetails";
import { archiveLabels } from "../archiveLabels";
import { direction, languages, languageNames, locales, SITE_URL, translate, type Language } from "../i18n";
import { archiveCopy, archivePath } from "./archive2026";
import { countryFlag, WinnersByCountry } from "./WinnersByCountry";
import { orderedWinners, winnerStats, type WinnersArchive } from "./data";
import { winnersLabels } from "./labels";
import type { SeasonStatus } from "../season";

export function archiveDocument(lang: Language, data: WinnersArchive, status: SeasonStatus, css: string[], js: string, preview: boolean, releaseRecovery: string) {
  const [title, active, ended] = archiveCopy[lang];
  const description = status === "active" ? active : ended;
  const canonical = SITE_URL + archivePath(lang);
  const pageTitle = title + " · " + translate(lang, "brand");
  const pageDescription = description + " " + winnersLabels[lang].partial;
  const labels = winnersLabels[lang];
  const season = archiveLabels[lang];
  const countries = new Intl.DisplayNames([locales[lang]], { type: "region" });
  const dates = new Intl.DateTimeFormat(locales[lang], { dateStyle: "long", timeZone: "UTC", calendar: "gregory" });
  const records = data.presentationEnabled ? orderedWinners(data.records) : [];
  const stats = winnerStats(records);

  return "<!doctype html>" + renderToStaticMarkup(<html lang={lang} dir={direction(lang)}><head>
    <meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
    <script dangerouslySetInnerHTML={{ __html: releaseRecovery }} />
    <title>{pageTitle}</title><meta name="description" content={pageDescription} />
    <meta property="og:type" content="website" />
    <meta property="og:title" content={pageTitle} />
    <meta property="og:description" content={pageDescription} />
    <meta property="og:url" content={canonical} />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content={pageTitle} />
    <meta name="twitter:description" content={pageDescription} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
      "@context": "https://schema.org", "@type": "CollectionPage", name: title,
      url: canonical, inLanguage: lang, description: pageDescription,
    }).replaceAll("<", "\\u003c") }} />
    <link rel="canonical" href={canonical} />
    {languages.map(language => <link key={language} rel="alternate" hrefLang={language} href={SITE_URL + archivePath(language)} />)}
    <link rel="alternate" hrefLang="x-default" href={SITE_URL + archivePath("ar")} />
    {preview && <meta name="robots" content="noindex, nofollow" />}
    {css.map(url => <link key={url} rel="stylesheet" href={url} />)}
  </head><body>
    <a className="skip-link" href="#archive-winner-list">{season.skip}</a>
    <header className="header"><a className="brand" href={`/${lang}/`}>{translate(lang, "brand")}</a></header>
    <main className="permanent-winners">
      <section className="season-hero" aria-labelledby="archive-title">
        <SeasonEmblem />
        <h1 id="archive-title">{title}</h1>
        <p>{description}</p>
        <SeasonStats stats={stats} language={lang} />
        <nav aria-label={season.winners}>
          <a className="primary" href="#archive-winner-list">{labels.allWinners}</a>
          {stats.countries > 0 && <a href="#archive-countries">{season.winnersByCountry}</a>}
        </nav>
      </section>
      <ChannelCta language={lang} status={status} placement="winners_archive" />
      <WinnersByCountry records={records} language={lang} />
      <section id="archive-winner-list" className="archive-panel" aria-labelledby="archive-winner-title" tabIndex={-1}>
        <h2 id="archive-winner-title">{labels.allWinners}</h2>
        <p>{labels.partial}</p>
        {records.length ? <ol className="archive-winner-list" role="list">{records.map(winner => <li key={winner.id} id={winner.id}>
          <div>
            <strong className="archive-winner-name"><bdi>{winner.displayName}</bdi></strong>
            <div className="archive-winner-meta">
              {winner.country && <span><span aria-hidden="true">{countryFlag(winner.country)} </span>{countries.of(winner.country)}</span>}
              {winner.announcedOn && <time dateTime={winner.announcedOn}>{dates.format(new Date(winner.announcedOn))}</time>}
            </div>
          </div>
          <a href={winner.announcementUrl} rel="noopener noreferrer">{labels.source} <span aria-hidden="true">↗</span></a>
        </li>)}</ol> : <p>{season.noWinners}</p>}
      </section>
      <nav className="archive-languages" aria-label={translate(lang, "language")}>
        {languages.map(language => <a key={language} href={archivePath(language)} lang={language}
          aria-current={language === lang ? "page" : undefined}>{languageNames[language]}</a>)}
      </nav>
      <p>{translate(lang, "footerDisclaimer")}</p>
      <div id="archive-preferences"></div>
    </main><script type="module" src={js}></script></body></html>);
}
