import { useEffect, useState } from "react";
import { archiveLabels } from "./archiveLabels";
import { useLocale } from "./LocaleProvider";
import { archivePath } from "./winners/archive2026";
import { formatDate } from "./presentation";
import { SeasonEmblem, SeasonStats } from "./SeasonHeroDetails";
import { season } from "./season";
import { WinnerCelebration, motionQuery } from "./winners/Celebration";

export function SeasonHero({ stats, codeCount }: {
  stats: { winners: number; countries: number };
  codeCount: number;
}) {
  const { language } = useLocale();
  const labels = archiveLabels[language];
  const dates = season.verifiedDates;
  const [celebrate, setCelebrate] = useState(() =>
    typeof window !== "undefined" && !window.matchMedia(motionQuery).matches,
  );
  useEffect(() => {
    const preference = window.matchMedia(motionQuery);
    const stop = (event: MediaQueryListEvent) => {
      if (event.matches) setCelebrate(false);
    };
    preference.addEventListener("change", stop);
    return () => preference.removeEventListener("change", stop);
  }, []);

  return (
    <section className="season-hero" aria-labelledby="season-title">
      {celebrate && <WinnerCelebration kind="finale" />}
      <SeasonEmblem />
      <p className="season-status">{labels.status}</p>
      <h2 id="season-title">{labels.title}</h2>
      {dates && <p className="season-dates">
        <time dateTime={dates.startsOn}>{formatDate(dates.startsOn, language)}</time>
        {" — "}
        <time dateTime={dates.endsOn}>{formatDate(dates.endsOn, language)}</time>
        {" · "}
        <a href={dates.evidenceUrl}>{labels.datesSource}</a>
      </p>}
      <p>{labels.thanks}</p>
      <p className="season-farewell">{labels.farewell}</p>
      <SeasonStats stats={stats} language={language} codeCount={codeCount} />
      <nav aria-label={labels.status}>
        <a className="primary" href={archivePath(language)}>{labels.winners}</a>
        <a href="#browser">{labels.codes}</a>
      </nav>
    </section>
  );
}
