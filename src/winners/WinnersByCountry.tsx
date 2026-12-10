import { archiveLabels } from "../archiveLabels";
import { locales, type Language } from "../i18n";
import type { Winner } from "./data";

export function countryFlag(country: string) {
  return String.fromCodePoint(...Array.from(country, letter => letter.charCodeAt(0) + 127397));
}

export function WinnersByCountry({ records, language }: {
  records: readonly Pick<Winner, "country">[];
  language: Language;
}) {
  const counts = new Map<string, number>();
  for (const { country } of records) {
    if (country) counts.set(country, (counts.get(country) ?? 0) + 1);
  }
  if (!counts.size) return null;

  const locale = locales[language];
  const regions = new Intl.DisplayNames([locale], { type: "region" });
  const numbers = new Intl.NumberFormat(locale);
  const collator = new Intl.Collator(locale);
  const ranked = Array.from(counts, ([country, count]) => ({
    country, count, name: regions.of(country) ?? country,
  })).sort((a, b) => b.count - a.count || collator.compare(a.name, b.name));
  const highestCount = ranked[0].count;
  const heading = archiveLabels[language].winnersByCountry;

  return <section id="archive-countries" className="archive-panel" aria-labelledby="archive-countries-title">
    <h2 id="archive-countries-title">{heading}</h2>
    <ul className="country-summary" role="list">
      {ranked.map(({ country, name, count }) => <li key={country} data-country={country}>
        <span className="country-summary-name">
          <span aria-hidden="true">{countryFlag(country)}</span>
          <bdi>{name}</bdi>
        </span>
        <strong>{numbers.format(count)}</strong>
        <span className="country-summary-track" aria-hidden="true">
          <span className="country-summary-bar" style={{ inlineSize: `${100 * count / highestCount}%` }} />
        </span>
      </li>)}
    </ul>
  </section>;
}
