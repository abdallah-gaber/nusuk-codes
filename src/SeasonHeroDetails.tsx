import { archiveLabels } from "./archiveLabels";
import { locales, type Language } from "./i18n";

export function SeasonEmblem() {
  return <div className="season-emblem" aria-hidden="true">
    <span>✦</span>
    <div className="season-trophy">
      <svg viewBox="0 0 32 32" focusable="false">
        <path d="M10 5h12v8a6 6 0 0 1-12 0V5Zm0 3H5v3a5 5 0 0 0 5 5m12-8h5v3a5 5 0 0 1-5 5m-6 3v7m-5 1h10" />
      </svg>
    </div>
    <span>✦</span>
  </div>;
}

export function SeasonStats({ stats, language, codeCount }: { stats: { winners: number; countries: number }; language: Language; codeCount?: number }) {
  const labels = archiveLabels[language];
  const number = new Intl.NumberFormat(locales[language]);
  return <dl className={codeCount === undefined ? "season-stats" : "season-stats season-stats-with-codes"}>
    <div><dt>{labels.verifiedWinners}</dt><dd>{number.format(stats.winners)}</dd></div>
    {codeCount !== undefined && <div><dt>{labels.collectedCodes}</dt><dd>{number.format(codeCount)}</dd></div>}
    <div><dt>{labels.countries}</dt><dd>{number.format(stats.countries)}</dd></div>
  </dl>;
}
