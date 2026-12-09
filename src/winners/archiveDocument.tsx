import { renderToStaticMarkup } from "react-dom/server";
import { ChannelCta } from "../ChannelCta";
import { direction, languages, languageNames, locales, SITE_URL, translate, type Language } from "../i18n";
import { archiveCopy, archivePath } from "./archive2026";
import { orderedWinners, type WinnersArchive } from "./data";
import { winnersLabels } from "./labels";
import type { SeasonStatus } from "../season";

export function archiveDocument(lang: Language, data: WinnersArchive, status: SeasonStatus, css: string[], js: string, preview: boolean) {
  const [title, active, ended] = archiveCopy[lang];
  const description = status === "active" ? active : ended;
  const labels = winnersLabels[lang];
  const countries = new Intl.DisplayNames([locales[lang]], {type:"region"});
  const dates = new Intl.DateTimeFormat(locales[lang], {dateStyle:"long", timeZone:"UTC", calendar:"gregory"});
  return "<!doctype html>" + renderToStaticMarkup(<html lang={lang} dir={direction(lang)}><head>
    <meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>{title + " · " + translate(lang,"brand")}</title><meta name="description" content={description + " " + labels.partial}/>
    <link rel="canonical" href={SITE_URL + archivePath(lang)}/>
    {languages.map(l => <link key={l} rel="alternate" hrefLang={l} href={SITE_URL + archivePath(l)}/>)}
    <link rel="alternate" hrefLang="x-default" href={SITE_URL + archivePath("ar")}/>
    {preview && <meta name="robots" content="noindex, nofollow"/>}
    {css.map(url => <link key={url} rel="stylesheet" href={url}/>)}
  </head><body><header className="header"><a className="brand" href={`/${lang}/`}>{translate(lang,"brand")}</a></header>
    <main className="permanent-winners"><h1>{title}</h1><p>{description}</p><p>{labels.partial}</p>
    <ChannelCta language={lang} status={status} placement="winners_archive"/>
    <ol>{(data.presentationEnabled ? orderedWinners(data.records) : []).map(w => <li key={w.id}>
      <strong><bdi>{w.displayName}</bdi></strong>{w.country && <> · {countries.of(w.country)}</>}
      {w.announcedOn && <> · <time dateTime={w.announcedOn}>{dates.format(new Date(w.announcedOn))}</time></>}
      <a href={w.announcementUrl} rel="noopener noreferrer">{labels.source}</a>
    </li>)}</ol>
    <nav aria-label={translate(lang,"language")}>{languages.map(l => <a key={l} href={archivePath(l)} lang={l} aria-current={l === lang ? "page" : undefined}>{languageNames[l]}</a>)}</nav>
    <p>{translate(lang,"footerDisclaimer")}</p><div id="archive-preferences"></div>
    </main><script type="module" src={js}></script></body></html>);
}
