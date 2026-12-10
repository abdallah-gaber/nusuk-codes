import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { analytics } from "../analytics";
import { FixedLocale, useLocale } from "../LocaleProvider";
import { AnalyticsPreferences, useAnalyticsConsent } from "../AnalyticsPreferences";
import { isLanguage } from "../i18n";

function ArchivePreferences() {
  const { language } = useLocale();
  const { consent, choose } = useAnalyticsConsent();
  useEffect(() => {
    window.dispatchEvent(new Event("nusuk:ready"));
  }, []);
  useEffect(() => {
    const link = document.querySelector('[data-placement="winners_archive"]');
    const click = () => analytics.track("next_season_channel_click", {locale: language, season_status: __SEASON_STATUS__, cta_placement:"winners_archive"});
    link?.addEventListener("click", click);
    return () => link?.removeEventListener("click", click);
  }, [language]);
  return <AnalyticsPreferences consent={consent} onChoose={choose}/>;
}
const lang = document.documentElement.lang;
if (isLanguage(lang)) createRoot(document.getElementById("archive-preferences")!).render(<FixedLocale language={lang}><ArchivePreferences/></FixedLocale>);
