import { useRef, useState } from "react";
import { analytics, type Consent } from "./analytics";
import { useLocale } from "./LocaleProvider";
import { AnalyticsPreferencesLink } from "./AnalyticsPreferences";
import { feedbackClosed, feedbackLabels, keyOutcomes, futurePreferences, rememberFeedback, type Outcome, type Preference } from "./feedback";

export function SeasonFeedback({consent}: {consent?:Consent}) {
  const {language} = useLocale();
  const l = feedbackLabels[language];
  const [closed, setClosed] = useState(feedbackClosed);
  const [outcome, setOutcome] = useState<Outcome>();
  const [preference, setPreference] = useState<Preference>();
  const [message, setMessage] = useState<"failed"|"queued">();
  const done = useRef(false);
  if (closed) return null;
  return <section className="season-feedback" aria-labelledby="feedback-title">
    <h2 id="feedback-title">{l.title}</h2>
    {message === "queued" ? <p role="status">{l.queued}</p> : <>
    <p>{l.intro}</p><form onSubmit={event => {
      event.preventDefault();
      if (done.current || feedbackClosed()) { setClosed(true); return; }
      if (!outcome || !preference || consent !== "granted" || !analytics.eligible ||
        !analytics.track("season_feedback", {locale:language, key_outcome:outcome, future_preference:preference})) {
        setMessage("failed"); return;
      }
      done.current = true;
      rememberFeedback("queued"); setMessage("queued");
    }}>
      <fieldset><legend>{l.q1}</legend>{keyOutcomes.map((value,i) => <label key={value}><input type="radio" name="key_outcome" required value={value} checked={outcome === value} onChange={() => setOutcome(value)}/>{l.outcomes[i]}</label>)}</fieldset>
      <fieldset><legend>{l.q2}</legend>{futurePreferences.map((value,i) => <label key={value}><input type="radio" name="future_preference" required value={value} checked={preference === value} onChange={() => setPreference(value)}/>{l.preferences[i]}</label>)}</fieldset>
      {!analytics.eligible ? <p>{l.unavailable}</p> : consent !== "granted" && <p>{l.consent} <AnalyticsPreferencesLink/></p>}
      {message && <p role="status">{l[message]}</p>}
      <button type="submit" className="primary" disabled={!outcome || !preference || !analytics.eligible || consent !== "granted"}>{l.submit}</button>
      <button className="secondary" type="button" onClick={() => { rememberFeedback("dismissed"); setClosed(true); }}>{l.dismiss}</button>
    </form></>}
  </section>;
}
