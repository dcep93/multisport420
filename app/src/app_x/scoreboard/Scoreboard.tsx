import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createScoreboardController } from "./controller";
import { guillotine, headToHead, type Mode, type Team } from "./data";
import Autoscroller from "./Autoscroller";
import { Leaderboards, MatchupRoster, Roster } from "./PlayerDetails";
import { useLiveScoreboard } from "./useLiveScoreboard";
import { useDelayedScoreboard } from "./useDelayedScoreboard";
import { temporaryMatchups, type DisplayMatchup } from "./temporaryMatchups";
import "./scoreboard.css";

const points = (value: number | null) => value === null ? "—" : value.toFixed(2);
const percent = (value: number) => `${(value * 100).toFixed(2)}%`;

function TeamIcon({ team }: { team: Team }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return team.logo && team.logo !== failedUrl
    ? <img className="scoreboard-team-icon" src={team.logo} alt={`${team.name} icon`} onError={() => setFailedUrl(team.logo!)} />
    : <span className="scoreboard-team-icon scoreboard-team-initials" role="img" aria-label={`${team.name} icon`}>
      {team.name.trim().split(/\s+/).map(word => Array.from(word)[0]).slice(0, 2).join("").toUpperCase()}
    </span>;
}

function MatchupIcons({ teams, probability, pointsFor = false }: { teams: Team[]; probability: number | null; pointsFor?: boolean }) {
  return <div className="scoreboard-matchup-icons">
    <TeamIcon team={teams[0]} />
    <span className="scoreboard-versus" aria-hidden="true">vs</span>
    <TeamIcon team={teams[1]} />
    <p className="scoreboard-matchup-probability scoreboard-win" aria-label={`${teams[0].name} ${pointsFor ? "Points For" : "win"} probability`}>
      {probability === null ? "—" : percent(probability)}
      {pointsFor && <span className="scoreboard-points-for-label">Points For</span>}
    </p>
  </div>;
}

function Points({ team }: { team: Team }) {
  return <p className="scoreboard-points">
      <strong><span className="scoreboard-sr-only">Score: </span>{points(team.score)}</strong>
      <span className="scoreboard-projection" title="Projected final">
        <span className="scoreboard-sr-only">Projected final: </span>({points(team.projected)})
      </span>
    </p>;
}

function TeamScore({ team, probability, risk = false, bye = false, spotlight = false, showRoster = false, pointsFor = false }: { team: Team; probability?: number | null; risk?: boolean; bye?: boolean; spotlight?: boolean; showRoster?: boolean; pointsFor?: boolean }) {
  const underdog = !pointsFor && !risk && probability !== null && probability !== undefined && probability < .5;
  const favorite = !pointsFor && spotlight && !risk && probability !== null && probability !== undefined && probability > .5;
  const beansLabel = team.lossesIfLost === undefined ? "Loss streak unavailable"
    : `${team.lossesIfLost} consecutive fantasy ${team.lossesIfLost === 1 ? "loss" : "losses"} if ${team.name} loses this week`;
  const crownsLabel = team.winsIfWon === undefined ? "Win streak unavailable"
    : `${team.winsIfWon} consecutive fantasy ${team.winsIfWon === 1 ? "win" : "wins"} if ${team.name} wins this week`;
  return <section className="scoreboard-team" aria-label={team.name}>
    <div className="scoreboard-team-heading">
      <h2 className="scoreboard-team-name" title={team.name}>{team.name}</h2>
      {spotlight && team.record && <span className="scoreboard-team-record" title="Current record (wins–losses)">
        {team.record.wins}–{team.record.losses}
      </span>}
    </div>
    <Points team={team} />
    {underdog ? <p className="scoreboard-probability scoreboard-beans" aria-label={beansLabel} title={beansLabel}>
      <span aria-hidden="true">{team.lossesIfLost === undefined ? "—" : "🫘".repeat(team.lossesIfLost)}</span>
    </p> : favorite ? <p className="scoreboard-probability scoreboard-crowns" aria-label={crownsLabel} title={crownsLabel}>
      <span aria-hidden="true">{team.winsIfWon === undefined ? "—" : "👑".repeat(team.winsIfWon)}</span>
    </p> : probability !== undefined && (!spotlight || risk) && <p className={risk ? "scoreboard-probability scoreboard-risk" : "scoreboard-probability scoreboard-win"}>
      {probability === null ? "—" : percent(probability)}<span className="scoreboard-probability-label"> {risk ? "elimination" : "win"}</span>
    </p>}
    {bye && <p className="scoreboard-probability">Bye</p>}
    {showRoster && <Roster team={team} />}
  </section>;
}

function CompactMatchup({ teams, probability, pointsFor = false }: { teams: Team[]; probability: number | null; pointsFor?: boolean }) {
  return <div className="scoreboard-compact-matchup">
    <h2 className="scoreboard-team-name" title={teams[0].name}>{teams[0].name}</h2>
    <Points team={teams[0]} />
    <p className="scoreboard-probability scoreboard-win" aria-label={`${teams[0].name} ${pointsFor ? "Points For" : "win"} probability`}>
      {probability === null ? "—" : percent(probability)}<span className="scoreboard-probability-label"> {pointsFor ? "Points For" : "win"}</span>
    </p>
    <Points team={teams[1]} />
    <h2 className="scoreboard-team-name" title={teams[1].name}>{teams[1].name}</h2>
  </div>;
}

export type ScoreboardProps = {
  delayMs?: number;
  spotlight?: boolean;
  onRefreshReady?: (refresh: () => Promise<void>) => void;
  refreshRequestId?: number;
  shouldRefresh?: boolean;
};

export default function Scoreboard({ delayMs = 0, spotlight = true, onRefreshReady, refreshRequestId = 0, shouldRefresh = false }: ScoreboardProps) {
  const [query] = useState(() => new URLSearchParams(window.location.search));
  const [controller] = useState(() => createScoreboardController({
    ...(query.has("leagueId") ? { leagueId: query.get("leagueId")! } : {}),
    ...(query.has("year") ? { year: Number(query.get("year")) } : {}),
  }));
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const live = useLiveScoreboard(state.snapshot);
  const snapshot = useDelayedScoreboard(live.snapshot, delayMs);
  const [selectedMode, setSelectedMode] = useState<Mode | null>(() => {
    const mode = query.get("mode");
    return mode === "head-to-head" || mode === "guillotine" ? mode : null;
  });
  const [scrollPaused, setScrollPaused] = useState(false);
  const temporary = useMemo(() => snapshot ? temporaryMatchups(snapshot) : null, [snapshot]);
  const mode = temporary ? "head-to-head" : selectedMode ?? (state.snapshot?.knockout || state.snapshot?.leagueId === "367176096" ? "guillotine" : "head-to-head");
  const matchups: DisplayMatchup[] = useMemo(() => temporary ?? (snapshot ? headToHead(snapshot) : []), [snapshot, temporary]);
  const elimination = useMemo(() => snapshot && mode === "guillotine" ? guillotine(snapshot) : null, [snapshot, mode]);

  const lastRefreshRequest = useRef(refreshRequestId);
  const refresh = useCallback(async () => { await controller.refresh(); }, [controller]);
  useEffect(() => { onRefreshReady?.(refresh); }, [onRefreshReady, refresh]);
  useEffect(() => {
    controller.start();
    const timer = window.setInterval(() => void controller.refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [controller]);
  useEffect(() => {
    if (lastRefreshRequest.current === refreshRequestId) return;
    lastRefreshRequest.current = refreshRequestId;
    if (shouldRefresh) void refresh();
  }, [refreshRequestId, shouldRefresh, refresh]);

  return <main className={`scoreboard-page ${spotlight ? "scoreboard-spotlight" : "scoreboard-compact"}`}>
    {snapshot && state.extensionAvailable && <div className="scoreboard-workspace">
      <Autoscroller paused={scrollPaused} resetKey={mode}>
        {mode === "head-to-head" ? matchups.map(({ teams, probability, key, pointsFor, unavailable }) =>
          <article className={`scoreboard-card${spotlight && teams.length === 2 ? " scoreboard-paired" : ""}`} key={key} aria-label={`${teams.map(team => team.name).join(" versus ")}${pointsFor ? " · Points For" : ""}${unavailable ? " · unavailable" : ""}`}>
            {!spotlight && teams.length === 2 ? <CompactMatchup teams={teams} probability={probability} pointsFor={pointsFor} /> : <div className={`scoreboard-teams${teams.length === 1 ? " scoreboard-single" : ""}`}>
              {teams.map((team, i) => <Fragment key={team.id}><TeamScore team={team} bye={teams.length === 1}
                spotlight={spotlight} showRoster={spotlight && teams.length === 1} pointsFor={pointsFor}
                probability={teams.length === 1 ? undefined : probability === null ? null : i === 0 ? probability : 1 - probability} />
                {spotlight && teams.length === 2 && i === 0 && <MatchupIcons teams={teams} probability={probability} pointsFor={pointsFor} />}
              </Fragment>)}
            </div>}
            {spotlight && teams.length === 2 && <MatchupRoster left={teams[0]} right={teams[1]} showPointsForBaseline={pointsFor} />}
          </article>) : elimination?.teams.map(({ team, probability }) =>
          <article className="scoreboard-card scoreboard-elimination" key={team.id} aria-label={team.name}>
            <div className="scoreboard-teams scoreboard-single"><TeamScore team={team} probability={probability} risk spotlight={spotlight} showRoster={spotlight} /></div>
          </article>)}
        {mode === "head-to-head" && !matchups.length && <p className="scoreboard-empty">{snapshot.knockout ? "No head-to-head pairings. Select Guillotine below to see elimination risk." : "No matchups available this week."}</p>}
        {mode === "guillotine" && !elimination?.teams.length && <p className="scoreboard-empty">No teams with a positive projection this week.</p>}
      </Autoscroller>
      {spotlight && <Leaderboards snapshot={snapshot} />}
    </div>}
    {!snapshot && <section className="scoreboard-empty">
      <h2>{state.snapshot ? "Waiting for scoreboard delay…" : state.loading ? "Connecting to your league…" : "Scoreboard unavailable"}</h2>
      {!state.snapshot && !state.error && <p>Open your ESPN league in Chrome with the Multisport420 extension enabled.</p>}
    </section>}
    <footer className="scoreboard-toolbar">
      <div className="scoreboard-context">
        <h1>{state.snapshot?.leagueName ?? "Multisport420 Scoreboard"}</h1>
        {state.snapshot && <span>{state.snapshot.year} · Week {state.snapshot.week}</span>}
      </div>
      <div className="scoreboard-controls">
        {!temporary && <label>Mode <select value={mode} onChange={event => setSelectedMode(event.target.value as Mode)}>
          <option value="head-to-head">Head to head</option><option value="guillotine">Guillotine</option>
        </select></label>}
        <button type="button" disabled={state.loading} onClick={() => void controller.refresh()}>{state.loading ? "Fetching…" : "Refresh"}</button>
        {state.snapshot && <button type="button" aria-pressed={scrollPaused} onClick={() => setScrollPaused(paused => !paused)}>
          {scrollPaused ? "Resume scrolling" : "Pause scrolling"}
        </button>}
      </div>
      <div className="scoreboard-status" aria-live="polite">
        {snapshot && <span>Updated {new Date(snapshot.fetchedAt).toLocaleTimeString()}</span>}
        {state.error && state.snapshot && <strong>Showing previous data</strong>}
        {live.error && <span>{live.error}</span>}
        {mode === "guillotine" && elimination?.thunderdome && <strong className="scoreboard-thunderdome">THUNDERDOME · {elimination.teams.length} at risk{elimination.hidden ? ` · ${elimination.hidden} below 1%` : ""}</strong>}
      </div>
      {mode === "guillotine" && elimination?.incomplete && <p className="scoreboard-error" role="status">Missing scores or projections. Elimination risk is unavailable.</p>}
      {state.error && <div className="scoreboard-error" role="alert">{state.error}</div>}
    </footer>
  </main>;
}
