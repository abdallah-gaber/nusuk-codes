
import { translate, type Language } from "./i18n";
import type { SeasonStatus } from "./season";

export const channelUrl = "https://whatsapp.com/channel/0029VbERMspFy72LqkMOWg0J";
export type ChannelPlacement = "code_browser" | "finale" | "winners_archive";

export function ChannelCta({ language, status, placement, onFollow }: {
  language: Language; status: SeasonStatus; placement: ChannelPlacement; onFollow?: () => void;
}) {
  const prominent = status === "archived";
  return <aside className={"channel-cta" + (prominent ? " channel-finale" : "")} aria-label={translate(language, "channelAction")}>
    <div className="channel-message">
      <span className="channel-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" focusable="false">
          <path d="M20.6 11.8a8.6 8.6 0 0 1-12.8 7.5L3.5 20.5l1.2-4.2A8.6 8.6 0 1 1 20.6 11.8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/>
          <path fill="currentColor" d="M9 7.4c-.5-.1-.8.2-1 .5-.4.4-.7 1.1-.5 1.9.4 2.2 3.6 5.7 6.2 6.2.9.2 1.7-.1 2.2-.7.4-.4.6-1 .4-1.3-.1-.2-1.9-1.1-2.2-1.2-.4-.2-.6.1-.8.4l-.4.5c-.2.3-.4.3-.7.2a7 7 0 0 1-2.6-2.6c-.1-.3-.1-.5.1-.7l.4-.5c.2-.2.2-.5.1-.8l-.8-1.7c-.1-.2-.2-.2-.4-.2Z"/>
        </svg>
      </span>
      <div>
        <strong>{translate(language, "channelTitle")}</strong>
        <p>{translate(language, prominent ? "channelArchived" : "channelActive")}</p>
      </div>
    </div>
    <a className={prominent ? "primary" : "secondary"} href={channelUrl} target="_blank" rel="noopener noreferrer"
      data-placement={placement} onClick={onFollow}>
      {translate(language, "channelAction")} <span aria-hidden="true">↗</span>
      <span className="sr-only"> {translate(language, "newWindow")}</span>
    </a>
  </aside>;
}
