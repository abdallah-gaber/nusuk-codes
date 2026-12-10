import { useEffect, useRef, useState } from "react";
import { analytics, type Consent } from "./analytics";
import { useLocale } from "./LocaleProvider";
import { AnalyticsPreferencesLink } from "./AnalyticsPreferences";
import { feedbackClosed, feedbackLabels, keyOutcomes, futurePreferences, rememberFeedback, type Outcome, type Preference } from "./feedback";

export function SeasonFeedback({ consent, onDismiss }: { consent?: Consent; onDismiss: () => void }) {
  const { language } = useLocale();
  const labels = feedbackLabels[language];
  const [closed, setClosed] = useState(feedbackClosed);
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>();
  const [preference, setPreference] = useState<Preference>();
  const [message, setMessage] = useState<"failed" | "queued">();
  const heading = useRef<HTMLHeadingElement>(null);
  const receipt = useRef<HTMLParagraphElement>(null);
  const viewed = useRef(false);
  const opened = useRef(false);
  const submitted = useRef(false);
  const queued = message === "queued";

  useEffect(() => {
    const target = heading.current;
    if (closed || consent !== "granted" || !target || viewed.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!viewed.current && !document.hidden && entry?.intersectionRatio >= 0.5 &&
          analytics.track("season_feedback_prompt_view", { locale: language })) {
        viewed.current = true;
        observer.disconnect();
      }
    }, { threshold: 0.5 });
    const observeVisible = () => {
      observer.unobserve(target);
      if (!viewed.current && !document.hidden) observer.observe(target);
    };
    observeVisible();
    document.addEventListener("visibilitychange", observeVisible);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", observeVisible);
    };
  }, [closed, consent, language]);

  useEffect(() => {
    if (queued) receipt.current?.focus();
  }, [queued]);

  function dismiss() {
    analytics.track("season_feedback_prompt_dismiss", { locale: language });
    rememberFeedback("dismissed");
    setClosed(true);
    onDismiss();
  }

  if (closed) return null;
  return <section className="season-feedback" aria-labelledby="feedback-title">
    <h2 id="feedback-title" ref={heading}>{labels.title}</h2>
    {queued ? <p role="status" tabIndex={-1} ref={receipt}>{labels.queued}</p> : <>
      <div className="feedback-actions">
        <button type="button" className="primary feedback-open" aria-expanded={open} aria-controls="feedback-panel"
          onClick={() => {
            if (!open && !opened.current) opened.current = analytics.track("season_feedback_prompt_open", { locale: language });
            setOpen(!open);
          }}>
          {labels.open} <span aria-hidden="true">{open ? "−" : "+"}</span>
        </button>
        <button type="button" className="secondary feedback-dismiss" onClick={dismiss}>{labels.dismiss}</button>
      </div>
      <div id="feedback-panel" hidden={!open}>
        <p>{labels.intro}</p>
        <form onSubmit={event => {
          event.preventDefault();
          if (submitted.current || feedbackClosed()) {
            setClosed(true);
            onDismiss();
            return;
          }
          if (!outcome || !preference || consent !== "granted" || !analytics.eligible ||
            !analytics.track("season_feedback", { locale: language, key_outcome: outcome, future_preference: preference })) {
            setMessage("failed");
            return;
          }
          submitted.current = true;
          rememberFeedback("queued");
          setMessage("queued");
        }}>
          <fieldset><legend>{labels.q1}</legend>{keyOutcomes.map((value, i) =>
            <label key={value}><input type="radio" name="key_outcome" required value={value}
              checked={outcome === value} onChange={() => setOutcome(value)} />{labels.outcomes[i]}</label>)}
          </fieldset>
          <fieldset><legend>{labels.q2}</legend>{futurePreferences.map((value, i) =>
            <label key={value}><input type="radio" name="future_preference" required value={value}
              checked={preference === value} onChange={() => setPreference(value)} />{labels.preferences[i]}</label>)}
          </fieldset>
          {!analytics.eligible ? <p>{labels.unavailable}</p> : consent !== "granted" && <p>{labels.consent} <AnalyticsPreferencesLink /></p>}
          {message === "failed" && <p role="status">{labels.failed}</p>}
          <button type="submit" className="primary" disabled={!outcome || !preference || !analytics.eligible || consent !== "granted"}>
            {labels.submit}
          </button>
        </form>
      </div>
    </>}
  </section>;
}
