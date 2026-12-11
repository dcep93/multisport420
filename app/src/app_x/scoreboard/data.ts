import { guillotineSigma, headToHeadProbability, probNormalMinAll } from "./probability";
import { optimizeProjectedLineup, type ProjectedLineup } from "./lineup";
import { playerDetails, type Leaders, type RosterPlayer } from "./players";
import { currentStreak, type Streak } from "./lossStreak";
import { matchupPeriod, matchupTotals } from "./matchupPeriod";

export type Team = { id: number; name: string; logo?: string; score: number | null; projected: number | null; weeklyProjected?: number | null; record?: { wins: number; losses: number }; projectedLineup?: ProjectedLineup; players?: RosterPlayer[]; streak?: Streak };
export type ScoredTeam = Team & { score: number; projected: number };
export type Snapshot = { leagueId: string; leagueName: string; year: number; week: number; matchups: Team[][]; knockout: boolean; fetchedAt: number; matchupWeeks?: number[]; matchupWarning?: string; leaders?: Leaders; detailsWarning?: string };
export type Mode = "head-to-head" | "guillotine";
const finite = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null;
export const isScored = (team: Team): team is ScoredTeam => team.score !== null && team.projected !== null;

export function parseScoreboard(data: any, year: number, fetchedAt: number): Snapshot {
  if (!data || !Array.isArray(data.teams) || !Array.isArray(data.schedule) ||
      !/^\d+$/.test(String(data.id)) || finite(data.scoringPeriodId) === null) {
    throw new Error("ESPN returned incomplete scoreboard data. Refresh your league tab and try again.");
  }
  const { id: period, weeks } = matchupPeriod(data);
  const current = data.schedule.filter((matchup: any) => matchup.matchupPeriodId === period);
  // ESPN's native Knockout format (2026) puts all competitors in `teams`.
  // Older Guillotine leagues used the ordinary home/away schedule.
  const knockout = current.some((matchup: any) => Array.isArray(matchup.teams));
  const fallbackName = (id: number) => `Team ${id}`;
  const details = playerDetails(data, year);
  const names = new Map<number, string>(data.teams.map((team: any) => [team.id,
    (team.name || [team.location, team.nickname].filter(Boolean).join(" ") || fallbackName(team.id)).replace(/Monday Night/gi, "*")]));
  const logos = new Map<number, string | undefined>(data.teams.map((team: any) => {
    const authenticatedLogo = data.scoreboardDetails?.teamLogos?.[team.id];
    return [team.id, typeof authenticatedLogo === "string" && /^data:image\/(png|jpeg|gif|webp|avif);base64,/.test(authenticatedLogo)
      ? authenticatedLogo : typeof team.logo === "string" && /^https?:\/\//i.test(team.logo) ? team.logo : undefined];
  }));
  const records = new Map<number, Team["record"]>(data.teams.map((team: any) => {
    const record = team.record?.overall;
    return [team.id, record && Number.isInteger(record.wins) && record.wins >= 0 &&
      Number.isInteger(record.losses) && record.losses >= 0
      ? { wins: record.wins, losses: record.losses } : undefined];
  }));
  const warnings = new Set<string>();
  const matchupWeeks = knockout ? [data.scoringPeriodId] : weeks;
  const matchups: Team[][] = current
    .map((matchup: any) => (Array.isArray(matchup.teams) ? matchup.teams : [matchup.home, matchup.away])
      .filter((team: any) => team && finite(team.teamId) !== null &&
        !(team.eliminationMatchupPeriod > 0 && team.eliminationMatchupPeriod < period))
      .map((team: any) => {
        const projectedLineup = optimizeProjectedLineup(data, team, year);
        const totals = matchupTotals(data, team, year, matchupWeeks, projectedLineup ? projectedLineup.projected : finite(team.totalProjectedPointsLive));
        totals.warnings.forEach(warning => warnings.add(warning));
        const players = details.roster(team, projectedLineup);
        const streak = knockout ? undefined : currentStreak(data, team.teamId, period);
        const logo = logos.get(team.teamId);
        const record = records.get(team.teamId);
        return { id: team.teamId, name: names.get(team.teamId) || fallbackName(team.teamId),
          score: totals.score, projected: totals.projected,
          ...(totals.weeklyProjected !== undefined ? { weeklyProjected: totals.weeklyProjected } : {}),
          ...(record ? { record } : {}),
          ...(logo ? { logo } : {}),
          ...(projectedLineup ? { projectedLineup } : {}), ...(players ? { players } : {}),
          ...(streak ? { streak } : {}) };
      }))
    .filter((teams: Team[]) => teams.length > 0);
  return { leagueId: String(data.id), leagueName: data.settings?.name || `League ${data.id}`,
    year, week: data.scoringPeriodId, matchups, knockout, fetchedAt, matchupWeeks,
    ...(warnings.size ? { matchupWarning: [...warnings].join(" ") } : {}),
    ...(details.leaders ? { leaders: details.leaders } : {}), ...(details.warning ? { detailsWarning: details.warning } : {}) };
}

export function headToHead(snapshot: Snapshot) {
  if (snapshot.knockout) return [];
  return snapshot.matchups.map((matchup, index) => {
    const projectionWeek = (snapshot.matchupWeeks?.length ?? 0) > 1 && snapshot.week === snapshot.matchupWeeks?.[0] &&
      matchup.some(team => team.projected === null) && matchup.some(team => team.weeklyProjected != null)
      ? snapshot.week : undefined;
    // Select one scope for the entire pair; never compare a weekly total to a full total.
    const teams = (projectionWeek === undefined ? [...matchup] : matchup.map(team => ({ ...team, projected: team.weeklyProjected ?? null })))
      .sort((a, b) => (b.projected ?? -Infinity) - (a.projected ?? -Infinity));
    const probability = teams.length === 2 && teams.every(isScored)
      ? headToHeadProbability(teams[0] as ScoredTeam, teams[1] as ScoredTeam) : null;
    return { teams, probability, key: index, projectionWeek };
  }).sort((a, b) =>
    (a.probability === null ? Infinity : Math.abs(a.probability - 0.5)) -
    (b.probability === null ? Infinity : Math.abs(b.probability - 0.5)));
}

export function guillotine(snapshot: Snapshot) {
  const unique = [...new Map(snapshot.matchups.flat().map(team => [team.id, team])).values()];
  // A missing projection must not silently remove an eligible competitor.
  const incomplete = unique.some(team => team.projected === null || (team.projected > 0 && team.score === null));
  const teams = unique.filter(team => team.projected === null || team.projected > 0);
  const risks = incomplete ? teams.map(() => null) : probNormalMinAll(
    teams.map(team => team.projected!), teams.map(team => guillotineSigma(team.score!, team.projected!)));
  const all = teams.map((team, i) => ({ team, probability: risks[i] }))
    .sort((a, b) => (b.probability ?? 0) - (a.probability ?? 0));
  const atRisk = all.filter(team => team.probability !== null && team.probability > 0.01);
  const thunderdome = !incomplete && atRisk.length > 0 && atRisk.length <= 3;
  return { teams: thunderdome ? atRisk : all, thunderdome, incomplete, hidden: thunderdome ? all.length - atRisk.length : 0 };
}
