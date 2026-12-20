import { SeasonFeedback } from "./SeasonFeedback";
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import {
  HISTORY_KEY,
  SEASON,
  loadFeed,
  moveForward,
  newHistory,
  officialUrl,
  parseHistory,
  readHistory,
  restoreCurrent,
  writeHistory,
  shuffled,
  type Feed,
  type History,
} from "./core";
import "./style.css";
import { CodeList } from "./CodeList";
import { archiveCopy, archivePath } from "./winners/archive2026";
import { ChannelCta } from "./ChannelCta";
import { OfficialAppIntro, CreatorSupport } from "./CommunityLinks";
import { getProgress } from "./discovery";
import { formatDate, formatSeason } from "./presentation";
import { LocaleProvider, LanguageLinks, LanguageSelector, useLocale } from "./LocaleProvider";
import { LocalizedError, type TranslationKey } from "./i18n";
import { analytics, productionTracking, trackingEnvironment, sanitizedAnalyticsUrl } from "./analytics";
import { AnalyticsPreferences, AnalyticsPreferencesLink, useAnalyticsConsent } from "./AnalyticsPreferences";
import { ConsentBanner } from "./ConsentBanner";
import { copyText } from "./clipboard";
import { shareWebsite, whatsappUrl } from "./sharing";
import { archiveLabels } from "./archiveLabels";
import { SeasonHero } from "./SeasonHero";
import { WinnersByCountry } from "./winners/WinnersByCountry";
import { winnerStats, type WinnersArchive } from "./winners/data";
import winnersData from "./winners/data.json";
import seasonManifest from "../public/data/manifest.json";

const archived = __SEASON_STATUS__ === "archived";
const archivedRecords = __SEASON_STATUS__ === "archived" ? (winnersData as WinnersArchive).records : [];
const finaleStats = __SEASON_STATUS__ === "archived" ? winnerStats(archivedRecords) : undefined;
// Vite signals a preload failure before rejecting the import. Keep the rest
// of the app mounted if the retry also fails and an archive link is available.
const unavailableWinners = { default: (): React.ReactNode => null };
const ArchivedWinners = lazy(() => import("./winners/Winners")
  .then(module => ({ default: module.ArchivedWinners }))
  .catch(() => unavailableWinners));
const Winners = __WINNERS_ENABLED__
  ? lazy<React.ComponentType<{ now: number }>>(() => import("./winners/Winners").catch(() => unavailableWinners))
  : null;

function initialHistory() {
  try {
    return readHistory(localStorage);
  } catch {
    return newHistory();
  }
}
function App() {
  const { language, locale, t, n } = useLocale();
  const archive = archiveLabels[language];
  const shareText = archived ? archive.description : t("shareText");
  const { consent, choose } = useAnalyticsConsent();
  const [feedbackEligible, setFeedbackEligible] = useState(false);
  const feedbackActions = useRef(new Set<string>());
  const progressSummary = useRef<HTMLElement>(null);

  function recordFeedbackAction(action: string) {
    if (feedbackActions.current.size >= 2) return;
    feedbackActions.current.add(action);
    if (feedbackActions.current.size === 2) setFeedbackEligible(true);
  }

  const [history, setHistory] = useState<History>(initialHistory);
  const [now, setNow] = useState(Date.now);
  const [feed, setFeed] = useState<Feed>();
  const [error, setError] = useState<TranslationKey | "">("");
  const [loading, setLoading] = useState(true);
  const [undo, setUndo] = useState<History>();
  const undoAction = useRef<"next" | "skipped" | "tried" | undefined>(undefined);
  const [notice, setNotice] = useState<TranslationKey | "">("");
  const [storageWarning, setStorageWarning] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("nusuk:theme") || "system";
    } catch {
      return "system";
    }
  });
  const [reset, setReset] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelReset = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const codeFocus = useRef<HTMLHeadingElement>(null);
  const codeControls = useRef<HTMLDivElement>(null);
  const viewedLocales = useRef(new Set<string>());
  const helpSummary = useRef<HTMLElement>(null);
  const [codeNotice, setCodeNotice] = useState<TranslationKey | "">("");
  const order = useMemo(
    () => archived ? [] : shuffled(feed?.codes || [], history.seed),
    [feed, history.seed],
  );
  async function reload() {
    setLoading(true);
    setError("");
    try {
      setFeed(await loadFeed());
    } catch (e) {
      setError(e instanceof LocalizedError ? e.key : "loadError");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    window.dispatchEvent(new Event("nusuk:ready"));
    void reload();
  }, []);
  useEffect(() => {
    if (archived) return;
    if (feed && restoreCurrent(history, order) !== history) return;
    try {
      writeHistory(localStorage, history);
    } catch {
      setStorageWarning(true);
    }
  }, [history, feed, order]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("nusuk:theme", theme);
    } catch {
      /* Theme remains available in memory. */
    }
  }, [theme]);
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === HISTORY_KEY) {
        try {
          setHistory(e.newValue ? parseHistory(e.newValue) : newHistory());
          setUndo(undefined);
          setCodeNotice("");
          setNotice("historySynced");
        } catch {
          setStorageWarning(true);
        }
      }
    };
    const net = () => setOnline(navigator.onLine);
    window.addEventListener("storage", sync);
    window.addEventListener("online", net);
    window.addEventListener("offline", net);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("online", net);
      window.removeEventListener("offline", net);
    };
  }, []);
  useEffect(() => {
    if (!archived && feed) setHistory((h) => restoreCurrent(h, order));
  }, [feed, order, history]);
  useEffect(() => {
    if (reset) {
      dialog.current?.showModal();
      cancelReset.current?.focus();
    } else dialog.current?.close();
  }, [reset]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!codeNotice) return;
    const timer = setTimeout(() => setCodeNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [codeNotice]);
  const entry = archived ? undefined : feed?.codes.find((e) => e.code === history.current);
  const current = entry?.code;
  const browserReady = !loading && !error && !!current;
  useEffect(() => {
    const target = codeControls.current;
    if (!browserReady || !target || consent !== "granted" || !analytics.eligible ||
        viewedLocales.current.has(language) || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || entry.intersectionRatio < 1 || document.hidden) return;
      viewedLocales.current.add(language);
      analytics.track("code_browser_view", { locale: language });
      observer.disconnect();
    }, { threshold: 1 });
    const watch = () => {
      observer.disconnect();
      if (!document.hidden && !viewedLocales.current.has(language)) observer.observe(target);
    };
    watch();
    document.addEventListener("visibilitychange", watch);
    return () => {
      document.removeEventListener("visibilitychange", watch);
      observer.disconnect();
    };
  }, [browserReady, consent, language]);
  const progress = useMemo(
    () => getProgress(feed?.codes || [], history),
    [feed, history],
  );
  const percentage = progress.percentage > 0 && progress.percentage < 0.1
    ? t("tinyProgress")
    : (Math.min(progress.percentage, progress.remaining ? 99.9 : 100) / 100).toLocaleString(locale, { style: "percent", maximumFractionDigits: 1 });
  function advance(action: "next" | "skipped" | "tried") {
    setUndo(history);
    undoAction.current = action;
    const next = moveForward(history, current, order, action);
    setHistory(next.history);
    if (action === "tried") analytics.track("mark_tried", { locale: language });
    else if (action === "skipped") analytics.track("skip_code", { locale: language });
    else if (next.current) analytics.track("next_code", { locale: language });
    setCodeNotice(
      action === "tried"
        ? "triedNotice"
        : action === "skipped"
          ? "skippedNotice"
          : "nextNotice",
    );
    requestAnimationFrame(() => codeFocus.current?.focus());
  }
  async function copy(text: string, message: TranslationKey, source: "browser" | "search" | "creator" = "browser") {
    const showNotice = source === "browser" ? setCodeNotice : setNotice;
    try {
      await copyText(text);
      analytics.track("copy_code", { locale: language, source });
      if (source !== "creator") recordFeedbackAction("copy:" + text);
      showNotice(message);
    } catch {
      showNotice("copyFailed");
    }
  }
  async function share() {
    try {
      const method = await shareWebsite(language, t("brand"), shareText, {
        share: typeof navigator.share === "function" ? (data) => navigator.share(data) : undefined,
        copy: copyText,
      });
      analytics.track("share_website", { locale: language, share_method: method });
      if (method === "clipboard") setNotice("siteCopied");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNotice("shareFailed");
    }
  }
  function exportHistory() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(history, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `nusuk-history-${SEASON}.json`;
    a.click();
    analytics.track("history_export", { locale: language });
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importHistory(f?: File) {
    if (!f) return;
    try {
      if (f.size > 2000000) throw new LocalizedError("fileTooLarge");
      const h = parseHistory(await f.text());
      setHistory((old) => ({
        ...old,
        seen: [...new Set([...old.seen, ...h.seen])],
        tried: [...new Set([...old.tried, ...h.tried])],
        skipped: [...new Set([...old.skipped, ...h.skipped])],
      }));
      setUndo(undefined);
      setNotice("historyImported");
      analytics.track("history_import", { locale: language });
    } catch (e) {
      setNotice(e instanceof LocalizedError ? e.key : "invalidHistory");
    }
    if (file.current) file.current.value = "";
  }
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const stale =
    !archived && feed && now - Date.parse(feed.manifest.generatedAt) > 7 * 86400000;
  function undoButton() {
    return (
      <button disabled={!undo} onClick={() => {
        if (!undo) return;
        if (undoAction.current === "tried") analytics.track("undo_tried", { locale: language });
        undoAction.current = undefined;
        setHistory(undo);
        setUndo(undefined);
        setCodeNotice("undoNotice");
        requestAnimationFrame(() => codeFocus.current?.focus());
      }}>{t("undo")}</button>
    );
  }
  return (
    <>
      <a className="skip-link" href={archived ? "#winners-history" : "#browser"}>
        {archived ? archive.skip : t("skipToCodes")}</a>
      <header className="header">
        <a className="brand" href="#">
          <span className="brand-mark" aria-hidden="true">✦</span>
          <h1>{t("brand")}</h1>
        </a>
        <nav aria-label={t("siteSettings")}>
          <LanguageSelector />
          <button
            className="icon-button"
            aria-label={`${t("changeTheme")}: ${t(theme === "system" ? "themeSystem" : theme === "dark" ? "themeDark" : "themeLight")}`}
            onClick={() =>
              setTheme(
                theme === "system"
                  ? "dark"
                  : theme === "dark"
                    ? "light"
                    : "system",
              )
            }
          >
            <span aria-hidden="true">{theme === "dark" ? "☾" : theme === "light" ? "☀" : "◐"}</span>
          </button>
          <AnalyticsPreferencesLink />
        </nav>
      </header>
      <main>
        {archived ? <>
          {finaleStats && <SeasonHero stats={finaleStats} codeCount={seasonManifest.codeCount} />}
          {__WINNERS_ENABLED__ && <WinnersByCountry records={archivedRecords} language={language} />}
          <section id="winners-history" className="season-winners" aria-labelledby="winners-history-title" tabIndex={-1}>
            <Suspense fallback={<h2 id="winners-history-title">{archive.winners}</h2>}><ArchivedWinners /></Suspense>
          </section>
        </> : Winners && <div className="winners-slot">
          <Suspense fallback={null}><Winners now={now} /></Suspense>
        </div>}
        <section id="browser" className="code-card" aria-labelledby="browser-title" tabIndex={-1}>
          <h2 id="browser-title">{archived ? archive.codes : t("communityCodes")}</h2>
          {archived ? <>
            <p>{archive.codeNotice}</p>
            <CodeList entries={feed?.codes || []} history={history} loading={loading} error={!!error}
              help={archive.searchHelp} />
            {error && <div className="state">
              <p>{t(error)}</p>
              <button className="primary" onClick={() => void reload()}>{t("retry")}</button>
            </div>}
          </> : loading ? (
            <div className="state" role="status">
              <div className="skeleton" />
              <p>{t("loadingCodes")}</p>
            </div>
          ) : error ? (
            <div className="state">
              <h3>{t("connectionTitle")}</h3>
              <p>{error && t(error)}</p>
              <button className="primary" onClick={() => void reload()}>
                {t("retry")}</button>
              <a
                href={"https://services.nusuk.sa/app"} onClick={() => analytics.track("open_nusuk", { locale: language, source: "error" })}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("openOfficial")}</a>
            </div>
          ) : !order.length ? (
            <div className="state">
              <h3>{t("emptyCodes")}</h3>
              <p>{t("emptyHelp")}</p>
              <a
                href={"https://services.nusuk.sa/app"} onClick={() => analytics.track("open_nusuk", { locale: language, source: "empty" })}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("openOfficialAlt")}</a>
            </div>
          ) : !current ? (
            <div className="state">
              <span className="state-symbol">✓</span>
              <h3>{t("exhaustedTitle")}</h3>
              <p>{t("exhaustedHelp")}</p>
              <button className="primary" onClick={() => setReset(true)}>
                {t("newRound")}</button>
            </div>
          ) : (
            <>
              <div className="code-controls" ref={codeControls}>
                <h3 ref={codeFocus} tabIndex={-1} dir="ltr" className="code">
                  {current}
                </h3>
                <div className="browse-actions">
                  <button className="primary copy-code" onClick={() => void copy(current, "codeCopied")}>
                    {t("copy")}
                  </button>
                  <button className="secondary next-code" onClick={() => advance("next")}>
                    {t("nextCode")}
                  </button>
                </div>
              </div>
              <div className="local-actions">
                <button onClick={() => advance("tried")}>{t("tried")}</button>
                <button onClick={() => advance("skipped")}>{t("skip")}</button>
                {undoButton()}
              </div>
              <div className="official-options">
                <a
                  className="official-action"
                  aria-describedby="official-summary"
                  href={officialUrl(current)} onClick={() => {
                    analytics.track("open_nusuk", { locale: language, source: "browser" });
                    recordFeedbackAction("open:" + current);
                  }}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("officialLink")} <span aria-hidden="true">↗</span>
                  <span className="sr-only"> {t("newWindow")}</span>
                </a>
                <span id="official-summary" className="sr-only">{t("officialSummary")}</span>
                <details className="official-note">
                  <summary>
                    <span className="official-note-icon" aria-hidden="true">i</span>
                    {t("officialNote")}
                  </summary>
                  <p className="official-help">{t("officialHelp")}</p>
                  <a className="trust-link" href="#sources">{t("sourceNav")}</a>
                </details>
              </div>
              <p className="code-notice" role="status">{codeNotice && t(codeNotice)}</p>
            </>
          )}
          {!browserReady && undo && <div className="local-actions">{undoButton()}</div>}
        </section>
        {(!online || feed?.cached || storageWarning || feed?.manifest.maintenance) && (
          <div className="banner" role="status">
            {!online && <p>{t("offline")}</p>}
            {feed?.cached && <p>{t("cachedNotice")}</p>}
            {storageWarning && <p>{t("storageWarning")}</p>}
            {feed?.manifest.maintenance && <p>{t("maintenance")}</p>}
          </div>
        )}
        {!archived && <ChannelCta language={language} status="active" placement="code_browser" onFollow={() => analytics.track("next_season_channel_click", {locale: language, season_status: "active", cta_placement: "code_browser"})} />}
        {archived && <ChannelCta language={language} status="archived" placement="finale" onFollow={() => analytics.track("next_season_channel_click", {locale: language, season_status: "archived", cta_placement: "finale"})} />}
        {!archived && feedbackEligible && <SeasonFeedback consent={consent} onDismiss={() => progressSummary.current?.focus()} />}
        <section className="freshness" aria-label={t("dataFreshness")}>
          <p>{feed ? <>
            <strong>{t(feed.cached ? "cachedDate" : "releaseDate")}</strong>{" "}
            <time dateTime={feed.manifest.generatedAt}>{formatDate(feed.manifest.generatedAt, language)}</time>
            {!archived && stale && <span className="freshness-age">{t("staleNotice")}</span>}
          </> : loading ? t("seasonLoading") : t("seasonUnavailable")}</p>
          {feed && <p>{archived ? archive.codeNotice : t("freshnessMeaning")} <a href="#sources">{t("sourceNav")}</a></p>}
        </section>
        <details className="progress-card" onToggle={(event) => {
          if (!event.currentTarget.open) return;
          analytics.track("secondary_feature_open", { locale: language, feature: "progress" });
        }}>
          <summary ref={progressSummary}>
            <strong>{t("yourJourney")}</strong>
            {!archived && feed && <span className="progress-count">{n(progress.remaining)} {t("remaining")}</span>}
          </summary>
          <div className="progress-panel">
            <p>{t("localHistory")} {t("progressDisclaimer")}</p>
            <p className="progress-summary">
              {t("progressReadout", { seen: n(progress.seen), total: n(progress.total), percent: percentage })}
            </p>
            <progress aria-label={t("progressLabel")}
              value={progress.seen} max={progress.total || 1} />
            <div className="local-counts">
              <span>{t("tried")} <b>{n(progress.tried)}</b></span>
              <span>{t("skipped")} <b>{n(progress.skipped)}</b></span>
            </div>
            <h3>{t("manageHistory")}</h3>
            <div className="history-actions">
              <button onClick={exportHistory}>{t("exportHistory")}</button>
              {!archived && <>
                <button onClick={() => file.current?.click()}>{t("importHistory")}</button>
                <button onClick={() => setReset(true)}>{t("resetHistory")}</button>
              </>}
            </div>
            <input ref={file} hidden type="file" accept="application/json,.json"
              onChange={(e) => void importHistory(e.target.files?.[0])} />
            <p>{t("privacyNote")}</p>
          </div>
        </details>
        {!archived && <CodeList entries={feed?.codes || []} history={history} loading={loading} error={!!error}
          onCopy={(code) => void copy(code, "listCopied", "search")} />}
        {analytics.eligible && !consent && <ConsentBanner onChoose={(value) => {
          choose(value);
          helpSummary.current?.focus({ preventScroll: true });
        }} />}
        <details id="how" className="how" onToggle={(event) => {
          if (event.currentTarget.open) analytics.track("secondary_feature_open", { locale: language, feature: "help" });
        }}>
          <summary ref={helpSummary}><h2>{archived ? archive.details : t("howNav")}</h2></summary>
          <div className="help-panel">
            {archived ? <p>{archive.description} {archive.codeNotice}</p> : <>
              <ol className="steps">
                {[
                  [t("step1Title"), t("step1Body")],
                  [t("step2Title"), t("step2Body")],
                  [t("step3Title"), t("step3Body")],
                ].map(([title, text]) => (
                  <li key={title}>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </li>
                ))}
              </ol>
              <OfficialAppIntro />
            </>}
          </div>
        </details>
        <section id="sources" className="source-box">
          <div>
            <h2>{t("transparencyTitle")}</h2>
            {feed && <p>{formatSeason(feed.manifest.season, language)}</p>}
            <p>
              {archived ? archive.codeNotice : t("transparencyBody")}</p>
            {entry && (
              <p className="source-detail">
                {t("observedSource")}{" "}<bdi dir="ltr">{entry.source}</bdi> {t("observedDate")}{" "}
                {formatDate(`${entry.observedAt}T00:00:00Z`, language)}
              </p>
            )}
            <p className="source-detail">{t("sourceDisclaimer")}</p>
          </div>
        </section>
        <section id="faq" className="faq">
          <h2>{t("faqTitle")}</h2>
          {[
            [
              t("faq1Question"),
              t("faq1Answer"),
            ],
            [
              t("faq2Question"),
              t("faq2Answer"),
            ],
            [
              t("faq3Question"),
              t("faq3Answer"),
            ],
            [
              t("faq4Question"),
              t("faq4Answer"),
            ],
            [
              t("faq5Question"),
              archived ? `${t("localHistory")} ${t("progressDisclaimer")}` : t("faq5Answer"),
            ],
            [
              t("faq6Question"),
              t("faq6Answer"),
            ],
          ].map(([q, a], index) => (!archived || index === 2 || index >= 4) && (
            <details key={index}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
        <section className="closing">
          {archived ? <a className="season-official-reference" href="https://www.nusuk.sa/"
            target="_blank" rel="noopener noreferrer">
            {archive.officialReference}<span className="sr-only"> {t("newWindow")}</span>
          </a> : <>
            <h2>{t("continueNusuk")}</h2>
            <p>{t("officialTerms")}</p>
            <a
              className="primary"
              href={"https://services.nusuk.sa/app"} onClick={() => analytics.track("open_nusuk", { locale: language, source: "footer" })}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("openOfficial")}</a>
          </>}
          <div className="share-actions"><button onClick={() => void share()}>{t("shareSite")}</button>
          <a href={whatsappUrl(language, shareText)} target="_blank" rel="noopener noreferrer">{t("shareWhatsApp")} <span className="sr-only">{t("newWindow")}</span></a></div>
        </section>
        {!archived && <CreatorSupport consent={consent} onCopy={(code) => void copy(code, "creatorCopied", "creator")} />}
        <AnalyticsPreferences consent={consent} onChoose={choose} />
      </main>
      <footer>
        <a className="brand" href="#">
          {t("footerBrand")}</a>
        <p>
          {t("footerDisclaimer")}<br />
          {t("footerPrivacy")}</p>
        <nav className="footer-nav" aria-label={t("navigation")}>
          {__WINNERS_ENABLED__ && <a href={archivePath(language)}>{archiveCopy[language][0]}</a>}
          {archived && <a href="#winners-history">{archive.winners}</a>}
          <a href="#browser">{archived ? archive.codes : t("browseCodes")}</a>
          <a href="#how" onClick={() => {
            const help = document.getElementById("how") as HTMLDetailsElement;
            help.open = true;
          }}>{archived ? archive.details : t("howNav")}</a>
          <a href="#faq">{t("faqNav")}</a>
        </nav>
        <LanguageLinks />
      </footer>
      <div className="toast" role="status">
        {notice && t(notice)}
      </div>
      <dialog
        aria-labelledby="reset-heading"
        ref={dialog}
        onCancel={() => setReset(false)}
        onClose={() => setReset(false)}
      >
        <h2 id="reset-heading">{t("resetTitle")}</h2>
        <p>
          {t("resetHelp")}</p>
        <div className="main-actions">
          <button
            className="primary"
            onClick={() => {
              setHistory(newHistory());
              setUndo(undefined);
              setReset(false);
              setCodeNotice("");
              setNotice("resetNotice");
            }}
          >
            {t("confirmReset")}</button>
          <button
            className="secondary"
            ref={cancelReset}
            onClick={() => setReset(false)}
          >
            {t("cancel")}</button>
        </div>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LocaleProvider>
      <App />
      {productionTracking(trackingEnvironment) && <Analytics beforeSend={(event) => ({ ...event, url: sanitizedAnalyticsUrl(event.url) })} />}
    </LocaleProvider>
  </React.StrictMode>,
);
