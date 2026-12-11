import { describe, expect, it } from "vitest";
import { guillotine, headToHead, parseScoreboard } from "../../src/app_x/scoreboard/data";
import { headToHeadProbability } from "../../src/app_x/scoreboard/probability";
import { matchupLabel, matchupPeriod } from "../../src/app_x/scoreboard/matchupPeriod";

const stat = (week: number, value: number, source = 1) => ({ seasonId: 2026, scoringPeriodId: week, statSourceId: source, statSplitTypeId: 1, appliedTotal: value });
const entry = (id: number, slot = 0, stats = [stat(14, 20)]) => ({ playerId: id, lineupSlotId: slot,
  playerPoolEntry: { appliedStatTotal: 0, lineupLocked: false, player: { id, fullName: `Player ${id}`, defaultPositionId: 1, eligibleSlots: [0, 20], stats } } });
const league = (): any => ({ id: 203836968, scoringPeriodId: 14, status: { currentMatchupPeriod: 15 },
  settings: { scheduleSettings: { matchupPeriods: { 14: [14, 15], 15: [16, 17] } }, rosterSettings: { lineupSlotCounts: { 0: 1, 20: 2 } } },
  teams: [{ id: 6, name: "Alpha" }, { id: 7, name: "Bravo" }], schedule: [{ matchupPeriodId: 14,
    home: { teamId: 6, totalPointsLive: 40, totalProjectedPointsLive: 140, pointsByScoringPeriod: { 14: 40 }, rosterForCurrentScoringPeriod: { entries: [entry(1)] } },
    away: { teamId: 7, totalPointsLive: 30, totalProjectedPointsLive: 130, pointsByScoringPeriod: { 14: 30 }, rosterForCurrentScoringPeriod: { entries: [entry(2)] } },
  }, { matchupPeriodId: 15, home: { teamId: 6, totalPointsLive: 999, totalProjectedPointsLive: 999 } }] });
const parse = (data = league()) => parseScoreboard(data, 2026, 1000);

describe("ESPN matchup periods", () => {
  it("maps the scoring week before stale status and retains single-week fallback", () => {
    expect(matchupPeriod(league())).toEqual({ id: 14, weeks: [14, 15] });
    expect(matchupPeriod({ scoringPeriodId: 15, status: { currentMatchupPeriod: 14 } })).toEqual({ id: 14, weeks: [15] });
    expect(matchupPeriod({ scoringPeriodId: 4 })).toEqual({ id: 4, weeks: [4] });
    expect(parse().matchupWeeks).toEqual([14, 15]);
    expect(parse().matchups).toHaveLength(1);
  });
  it("keeps full projections unavailable while showing numeric weekly projections and odds", () => {
    const data = league();
    const snapshot = parse(data);
    expect(snapshot.matchups[0].map(team => team.projected)).toEqual([null, null]);
    expect(snapshot.matchups[0].map(team => team.weeklyProjected)).toEqual([140, 130]);
    const matchup = headToHead(snapshot)[0];
    expect(matchup.projectionWeek).toBe(14);
    expect(matchup.teams.map(team => team.projected)).toEqual([140, 130]);
    expect(matchup.teams.map(team => team.score)).toEqual([40, 30]);
    expect(matchup.probability).toBeCloseTo(headToHeadProbability({ score: 40, projected: 140 }, { score: 30, projected: 130 }), 10);
    expect(guillotine(snapshot).incomplete).toBe(true);
    expect(snapshot.matchupWarning).toMatch(/Week 15.*projections/i);
    expect(snapshot.matchups[0][0].players![0].projected).toBe(20);
  });
  it("adds complete future starting projections from roster and supplemental pool, allowing zero", () => {
    const data = league();
    data.schedule[0].home.rosterForCurrentScoringPeriod.entries[0].playerPoolEntry.player.stats.push(stat(15, 0));
    data.schedule[0].home.rosterForCurrentScoringPeriod.entries.push(entry(3, 20));
    data.scoreboardDetails = { players: [{ player: { id: 2, stats: [stat(15, 25)] } }] };
    const snapshot = parse(data);
    expect(snapshot.matchups[0].map(team => team.projected)).toEqual([140, 155]);
    expect(headToHead(snapshot)[0].probability).not.toBeNull();
    expect(headToHead(snapshot)[0].projectionWeek).toBeUndefined();
    expect(headToHead(snapshot)[0].teams.map(team => team.projected)).toEqual([155, 140]);
    expect(snapshot.matchupWarning).toBeUndefined();
  });
  it("uses weekly values for both opponents when only one full projection is available", () => {
    const data = league();
    data.schedule[0].away.rosterForCurrentScoringPeriod.entries[0].playerPoolEntry.player.stats.push(stat(15, 100));
    const snapshot = parse(data);
    expect(snapshot.matchups[0].map(team => team.projected)).toEqual([null, 230]);
    const matchup = headToHead(snapshot)[0];
    expect(matchup.projectionWeek).toBe(14);
    expect(matchup.teams.map(team => [team.id, team.projected])).toEqual([[6, 140], [7, 130]]);
    expect(matchup.probability).toBeCloseTo(headToHeadProbability({ score: 40, projected: 140 }, { score: 30, projected: 130 }), 10);
    expect(snapshot.matchups[0][1].projected).toBe(230);
  });
  it("keeps a missing weekly baseline unavailable even with complete future projections", () => {
    const data = league();
    delete data.schedule[0].home.totalProjectedPointsLive;
    for (const side of [data.schedule[0].home, data.schedule[0].away]) {
      side.rosterForCurrentScoringPeriod.entries[0].playerPoolEntry.player.stats.push(stat(15, 100));
    }
    const snapshot = parse(data), matchup = headToHead(snapshot)[0];
    expect(snapshot.matchups[0][0]).toMatchObject({ projected: null, weeklyProjected: null });
    expect(matchup.projectionWeek).toBe(14);
    expect(matchup.teams.map(team => [team.id, team.projected])).toEqual([[7, 130], [6, null]]);
    expect(matchup.probability).toBeNull();
  });
  it("preserves the current-week optimizer delta in weekly fallback", () => {
    const data = league();
    data.schedule[0].home.rosterForCurrentScoringPeriod.entries.push(entry(3, 20, [stat(14, 30)]));
    expect(parse(data).matchups[0][0]).toMatchObject({ projected: null, weeklyProjected: 150 });
    expect(headToHead(parse(data))[0].teams[0].projected).toBe(150);
  });
  it.each([
    [stat(15, 25, 0)], [{ ...stat(15, 25), seasonId: 2025 }], [{ ...stat(15, 25), statSplitTypeId: 0 }],
    [{ ...stat(15, 25), appliedTotal: null }], [stat(15, 25), stat(15, 26)],
  ].map(stats => ({ stats })))("requires unambiguous current-year weekly projection rows: $stats", ({ stats }) => {
    const data = league();
    data.schedule[0].home.rosterForCurrentScoringPeriod.entries[0].playerPoolEntry.player.stats.push(...stats);
    expect(parse(data).matchups[0][0].projected).toBeNull();
  });
  it("does not count prior weeks twice in authoritative second-week totals or lineup optimization", () => {
    const data = league(); data.scoringPeriodId = 15;
    const side = data.schedule[0].home;
    side.totalPointsLive = 140; side.totalProjectedPointsLive = 220; side.pointsByScoringPeriod = { 14: 100, 15: 40 };
    side.rosterForCurrentScoringPeriod.entries = [entry(1, 0, [stat(15, 20)]), entry(3, 20, [stat(15, 30)])];
    const snapshot = parse(data), team = snapshot.matchups[0][0];
    expect(team.weeklyProjected).toBeUndefined();
    expect(headToHead(snapshot)[0].projectionWeek).toBeUndefined();
    expect(team.score).toBe(140);
    expect(team.projected).toBe(230); // aggregate 220 + current-week optimizer delta 10
    expect(team.players![0].projected).toBe(20);
  });
  it("trusts authoritative live aggregates even when historical breakdown is absent", () => {
    const data = league(); data.scoringPeriodId = 15;
    Object.assign(data.schedule[0].home, { totalPointsLive: 291.86, totalProjectedPointsLive: 291.86 });
    delete data.schedule[0].home.pointsByScoringPeriod;
    expect(parse(data).matchups[0][0]).toMatchObject({ score: 291.86, projected: 291.86 });
  });
  it("requires all elapsed weeks when reconstructing absent actual totals; preserves negatives and zeros", () => {
    const data = league(); data.scoringPeriodId = 15;
    const side = data.schedule[0].home; delete side.totalPointsLive;
    side.pointsByScoringPeriod = { 14: -2, 15: 0 };
    expect(parse(data).matchups[0][0].score).toBe(-2);
    delete side.pointsByScoringPeriod[14];
    const snapshot = parse(data);
    expect(snapshot.matchups[0][0].score).toBeNull();
    expect(headToHead(snapshot)[0].probability).toBeNull();
    expect(snapshot.matchupWarning).toMatch(/actual/i);
  });
  it("includes commissioner adjustments only when reconstructing absent live actuals", () => {
    const data = league(); data.scoringPeriodId = 15;
    const side = data.schedule[0].away;
    side.pointsByScoringPeriod = { 14: 100, 15: 40 }; side.adjustment = -5;
    side.totalPointsLive = 135;
    expect(parse(data).matchups[0][1].score).toBe(135);
    delete side.totalPointsLive;
    expect(parse(data).matchups[0][1].score).toBe(135);
    side.adjustment = "unknown";
    expect(parse(data).matchups[0][1].score).toBeNull();
  });
  it("uses the mapped historical range after the season without inventing week progress", () => {
    const data = league(); data.scoringPeriodId = 19;
    data.schedule = [{ matchupPeriodId: 15,
      home: { teamId: 7, pointsByScoringPeriod: { 16: 124.56, 17: 167.3 }, totalPoints: 291.86, totalPointsLive: 291.86, totalProjectedPointsLive: 291.86 },
      away: { teamId: 1, pointsByScoringPeriod: { 16: 146.34, 17: 114.86 }, totalPoints: 261.2, totalPointsLive: 261.2, totalProjectedPointsLive: 261.2 },
    }];
    const snapshot = parse(data);
    expect(snapshot.matchupWeeks).toEqual([16, 17]);
    expect(snapshot.matchups[0].map(team => team.score)).toEqual([291.86, 261.2]);
    expect(matchupLabel(snapshot.week, snapshot.matchupWeeks)).toBe("Weeks 16–17");
  });
  it("applies only the current-week optimization delta before adding future starters", () => {
    const data = league();
    data.schedule[0].home.rosterForCurrentScoringPeriod.entries = [entry(1, 0, [stat(14, 20), stat(15, 15)]), entry(3, 20, [stat(14, 30)])];
    expect(parse(data).matchups[0][0].projected).toBe(165); // live 140 + weekly delta 10 + future 15
  });
  it("requires every occupied future starting slot, while absent and empty rosters differ", () => {
    const data = league(), side = data.schedule[0].away;
    side.rosterForCurrentScoringPeriod.entries = [entry(2, 0, [stat(15, 15)]), entry(3, 2)];
    expect(parse(data).matchups[0][1].projected).toBeNull();
    side.rosterForCurrentScoringPeriod.entries = [];
    expect(parse(data).matchups[0][1].projected).toBe(130);
    delete side.rosterForCurrentScoringPeriod;
    expect(parse(data).matchups[0][1].projected).toBeNull();
  });
  it("does not misclassify current-roster ownership when ESPN status points to a different matchup", () => {
    const data = league();
    data.scoreboardDetails = { players: [{ onTeamId: 0, player: { id: 1, stats: [stat(14, 40, 0)] } }] };
    expect(parse(data).leaders?.unowned).toEqual([]);
  });
  it("preserves single-week and native Knockout totals without future extrapolation", () => {
    const data = league(); delete data.settings.scheduleSettings; data.status.currentMatchupPeriod = 14;
    expect(parse(data).matchups[0][0].projected).toBe(140);
    expect(parse(data).matchups[0][0].weeklyProjected).toBeUndefined();
    expect(headToHead(parse(data))[0].projectionWeek).toBeUndefined();
    data.settings.scheduleSettings = { matchupPeriods: { 14: [14, 15] } };
    data.schedule = [{ matchupPeriodId: 14, teams: [data.schedule[0].home, data.schedule[0].away] }];
    expect(parse(data).matchups[0][0].projected).toBe(140);
    expect(parse(data).knockout).toBe(true);
    expect(parse(data).matchups[0][0].weeklyProjected).toBeUndefined();
    expect(headToHead(parse(data))).toEqual([]);
    expect(guillotine(parse(data)).incomplete).toBe(false);
  });
});
