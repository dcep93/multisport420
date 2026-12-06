import { describe, expect, it } from "vitest";
import { parseScoreboard, priorPointsFor } from "../../src/app_x/scoreboard/data";
import { headToHeadProbability } from "../../src/app_x/scoreboard/probability";
import { temporaryMatchups } from "../../src/app_x/scoreboard/temporaryMatchups";

const league = () => ({
  id: 203836968, scoringPeriodId: 3, status: { currentMatchupPeriod: 3 },
  teams: [1, 2, 3, 4, 7, 9, 10, 11].map(id => ({ id, name: `Renamed ${id}` })),
  schedule: [1, 2, 3, 4].flatMap(period => [[1, 9], [7, 3], [4, 2], [10, 11]].map(([home, away]) => ({
    matchupPeriodId: period,
    home: { teamId: home, totalPoints: home * 10, totalPointsLive: home, totalProjectedPointsLive: home + 20 },
    away: { teamId: away, totalPoints: away * 10, totalPointsLive: away, totalProjectedPointsLive: away + 20 },
  }))),
});

describe("completed-period Points For", () => {
  it("uses the matchup period, sums prior final scores once and excludes current/future totals", () => {
    const data = league();
    data.scoringPeriodId = 6; // Multi-scoring-period matchups still count each matchup once.
    data.schedule.push({ ...data.schedule[0] });
    const team = parseScoreboard(data, 2026, 0).matchups.flat().find(team => team.id === 9)!;
    expect(team.priorPointsFor).toBe(180);
    expect(team.score).toBe(9);
  });

  it("accepts zero and historical live-score fallback without inventing missing scores", () => {
    expect(priorPointsFor([], 10, 1)).toBe(0);
    expect(priorPointsFor([{ matchupPeriodId: 1, home: { teamId: 10, totalPoints: 0, totalPointsLive: 99 } }], 10, 2)).toBe(0);
    expect(priorPointsFor([{ matchupPeriodId: 1, away: { teamId: 10, totalPointsLive: 12 } }], 10, 2)).toBe(12);
    expect(priorPointsFor([{ matchupPeriodId: 1, home: { teamId: 10 } }], 10, 2)).toBeNull();
  });

  it("requires every prior period and rejects contradictory duplicate totals", () => {
    const history = [{ matchupPeriodId: 1, home: { teamId: 10, totalPoints: 12 } }];
    expect(priorPointsFor(history, 10, 3)).toBeNull();
    expect(priorPointsFor([...history, ...history], 10, 2)).toBe(12);
    expect(priorPointsFor([...history, { matchupPeriodId: 1, home: { teamId: 10, totalPoints: 15 } }], 10, 2)).toBeNull();
  });
});

describe("temporary three-bubble selector", () => {
  it("uses verified names when metadata is missing, preserving genuine live names and league scope", () => {
    const data = league();
    data.teams = data.teams.filter(team => team.id !== 10);
    data.teams.find(team => team.id === 2)!.name = "";
    data.teams.find(team => team.id === 7)!.name = "Team 7";
    const snapshot = parseScoreboard(data, 2026, 0);
    expect(temporaryMatchups(snapshot)!.map(card => card.teams[0].name)).toEqual([
      "Crystal Showers FC", "Team 7", "Operation Epstein's Fury",
    ]);
    snapshot.matchups = [];
    expect(temporaryMatchups(snapshot)![0].teams[0].name).toBe("Crystal Showers FC");
    data.id = 123;
    expect(parseScoreboard(data, 2026, 0).matchups.flat().find(team => team.id === 2)!.name).toBe("Team 2");
    const native = { ...data, id: 203836968,
      schedule: [{ matchupPeriodId: 3, teams: [{ teamId: 2, totalPointsLive: 1, totalProjectedPointsLive: 2 }] }] };
    expect(parseScoreboard(native, 2026, 0).matchups[0][0].name).toBe("Team 2");
  });

  it("selects by ID, preserves live names and target-first order, and replaces the full strip", () => {
    const snapshot = parseScoreboard(league(), 2026, 0);
    const result = temporaryMatchups(snapshot)!;
    expect(result.map(card => card.teams.map(team => team.id))).toEqual([[2, 4], [7, 3], [10, 9]]);
    expect(result[0].teams[0].name).toBe("Renamed 2");
    expect(result[0].probability).toBe(headToHeadProbability({ score: 2, projected: 22 }, { score: 4, projected: 24 }));
    expect(result[0].probability).toBeLessThan(.5);
    expect(snapshot.matchups).toHaveLength(4);
    expect(snapshot.matchups.flat().find(team => team.id === 10)!.score).toBe(10);
  });

  it("adds the prior baseline to live/projected totals while keeping only remaining-week uncertainty", () => {
    const snapshot = parseScoreboard(league(), 2026, 0);
    snapshot.matchups.flat().forEach(team => { team.streak = { type: "WIN", length: 2 }; });
    const result = temporaryMatchups(snapshot)![2];
    expect(result.teams.map(team => [team.priorPointsFor, team.score, team.projected])).toEqual([[200, 210, 230], [180, 189, 209]]);
    expect(result.probability).toBe(headToHeadProbability({ score: 210, projected: 230 }, { score: 189, projected: 209 }));
    // Shifting both baselines equally leaves the uncertainty and probability unchanged.
    snapshot.matchups.flat().forEach(team => { team.priorPointsFor! += 1000; });
    expect(temporaryMatchups(snapshot)![2].probability).toBe(result.probability);
    expect(result.pointsFor).toBe(true);
    expect(result.teams.every(team => team.streak === undefined)).toBe(true);
  });

  it("keeps two weekly slots if the selected teams play each other", () => {
    const snapshot = parseScoreboard(league(), 2026, 0);
    const teams = snapshot.matchups.flat();
    snapshot.matchups = [[teams.find(team => team.id === 7)!, teams.find(team => team.id === 2)!]];
    const result = temporaryMatchups(snapshot)!;
    expect(result).toHaveLength(3);
    expect(result.slice(0, 2).map(card => card.teams.map(team => team.id))).toEqual([[2, 7], [7, 2]]);
    expect(result[1].probability).toBeCloseTo(1 - result[0].probability!);
    expect(new Set(result.map(card => card.key)).size).toBe(3);
  });

  it("retains named unavailable slots, including renamed teams absent from the current schedule", () => {
    const snapshot = parseScoreboard(league(), 2026, 0);
    snapshot.matchups = [];
    const result = temporaryMatchups(snapshot)!;
    expect(result).toHaveLength(3);
    expect(result.every(card => card.unavailable && card.probability === null)).toBe(true);
    expect(result[0].teams.map(team => team.name)).toEqual(["Renamed 2", "Opponent unavailable"]);
    expect(result.flatMap(card => card.teams).every(team => team.score === null && team.projected === null)).toBe(true);
    delete snapshot.teamNames;
    expect(temporaryMatchups(snapshot)![2].teams.map(team => team.name)).toEqual(["Operation Epstein's Fury", "Sunday Night Reffing"]);
  });

  it.each(["priorPointsFor", "score", "projected"] as const)("does not calculate Points For probability with missing %s", field => {
    const snapshot = parseScoreboard(league(), 2026, 0);
    snapshot.matchups.flat().find(team => team.id === 10)![field] = null;
    expect(temporaryMatchups(snapshot)![2].probability).toBeNull();
  });

  it.each([{ a: 1, b: 0, chance: 1 }, { a: 0, b: 1, chance: 0 }, { a: 0, b: 0, chance: .5 }])("returns $chance for finished Points For totals $a versus $b", ({ a, b, chance }) => {
    const snapshot = parseScoreboard(league(), 2026, 0);
    for (const team of snapshot.matchups.flat()) {
      team.score = team.projected = 0;
      team.priorPointsFor = team.id === 10 ? a : b;
    }
    expect(temporaryMatchups(snapshot)![2].probability).toBe(chance);
  });

  it("leaves other leagues and native Knockout outside the override", () => {
    const snapshot = parseScoreboard(league(), 2026, 0);
    expect(temporaryMatchups({ ...snapshot, leagueId: "123" })).toBeNull();
    expect(temporaryMatchups({ ...snapshot, knockout: true })).toBeNull();
  });
});
