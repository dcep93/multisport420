import { isScored, type Snapshot, type Team } from "./data";
import { headToHeadProbability } from "./probability";
import { TEMPORARY_LEAGUE_ID, TEMPORARY_TEAM_NAMES } from "./temporaryLeague";

export type DisplayMatchup = {
  teams: Team[];
  probability: number | null;
  key: string | number;
  pointsFor?: boolean;
  unavailable?: boolean;
};

/** Temporary replacement strip, scoped to this ordinary ESPN league only. */
export function temporaryMatchups(snapshot: Snapshot): DisplayMatchup[] | null {
  if (snapshot.leagueId !== TEMPORARY_LEAGUE_ID || snapshot.knockout) return null;
  const teamsById = new Map(snapshot.matchups.flat().map(team => [team.id, team]));
  const missing = (id: number): Team => ({ id, name: snapshot.teamNames?.[id] ?? TEMPORARY_TEAM_NAMES[id] ?? `Team ${id}`, score: null, projected: null });
  const probability = (teams: Team[]) => teams.length === 2 && teams.every(isScored)
    ? headToHeadProbability(teams[0], teams[1]) : null;
  const weekly = (id: number): DisplayMatchup => {
    const matchup = snapshot.matchups.find(teams => teams.some(team => team.id === id));
    const target = matchup?.find(team => team.id === id) ?? missing(id);
    const opponent = matchup?.find(team => team.id !== id);
    const teams = [target, opponent ?? { id: -id, name: "Opponent unavailable", score: null, projected: null }];
    return { key: `weekly-${id}`, teams, probability: probability(teams), unavailable: !opponent };
  };
  const cumulative = (id: number): Team => {
    const team = teamsById.get(id) ?? missing(id);
    const baseline = team.priorPointsFor;
    return { ...team,
      score: baseline == null || team.score === null ? null : baseline + team.score,
      projected: baseline == null || team.projected === null ? null : baseline + team.projected,
      lossesIfLost: undefined, winsIfWon: undefined,
    };
  };
  const pointsForTeams = [cumulative(10), cumulative(9)];
  return [weekly(2), weekly(7), {
    key: "season-points-for", teams: pointsForTeams, pointsFor: true,
    probability: probability(pointsForTeams), unavailable: !pointsForTeams.every(isScored),
  }];
}
