import { analytics } from "./analytics";
import { translate, type Language } from "./i18n";
import type { SeasonStatus } from "./season";

export const channelUrl = "https://whatsapp.com/channel/0029VbERMspFy72LqkMOWg0J";
export type ChannelPlacement = "code_browser" | "finale" | "winners_archive";

export function ChannelCta({ language, status, placement }: {
  language: Language; status: SeasonStatus; placement: ChannelPlacement;
}) {
  const prominent = status === "archived";
  return <aside className={"channel-cta" + (prominent ? " channel-finale" : "")} aria-label={translate(language, "channelAction")}>
    <p>{translate(language, prominent ? "channelArchived" : "channelActive")}</p>
    <a className={prominent ? "primary" : "secondary"} href={channelUrl} target="_blank" rel="noopener noreferrer"
      onClick={() => analytics.track("next_season_channel_click", { locale: language, season_status: status, cta_placement: placement })}>
      {translate(language, "channelAction")} <span aria-hidden="true">↗</span>
      <span className="sr-only"> {translate(language, "newWindow")}</span>
    </a>
  </aside>;
}
