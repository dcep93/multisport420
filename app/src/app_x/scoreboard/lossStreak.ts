export type Streak = { type: "WIN" | "LOSS"; length: number };
type Matchup = { id?: number; matchupPeriodId?: number; winner?: string;
  home?: { teamId?: number }; away?: { teamId?: number } };
type League = { teams: { id: number; record?: { overall?: { streakType?: string; streakLength?: number } } }[];
  schedule: Matchup[] };

/** Consecutive completed results through this period, independent of projections. */
export function currentStreak(data: League, teamId: number, period: number): Streak | undefined {
  if (!Number.isInteger(period) || period < 1) return undefined;
  const schedule = data.schedule.filter(game => game.home?.teamId === teamId || game.away?.teamId === teamId);
  const played = (game: Matchup) => game.home?.teamId !== undefined && game.away?.teamId !== undefined;
  const final = (game: Matchup) => played(game) && ["HOME", "AWAY", "TIE"].includes(game.winner ?? "");
  const periods = new Map<number, Matchup[]>();
  for (const game of schedule) {
    const week = game.matchupPeriodId;
    if (!Number.isInteger(week) || week! < 1 || week! > period) continue;
    const games = periods.get(week!) ?? [];
    // Repeated schedule rows must not extend a streak. Keep conflicting rows
    // so they are treated as unreliable rather than choosing an arbitrary result.
    if (!games.some(other => other.home?.teamId === game.home?.teamId
      && other.away?.teamId === game.away?.teamId && other.winner === game.winner)) games.push(game);
    periods.set(week!, games);
  }
  let streak: Streak | undefined;
  for (let week = period; week >= 1; week--) {
    const games = periods.get(week);
    if (!games?.length) {
      if (week === period) continue;
      return fromRecord();
    }
    const matches = games.filter(played);
    if (!matches.length) continue; // Byes neither extend nor break a streak.
    if (week === period && matches.every(game => !final(game))) continue;
    // Multiple distinct results in a period have no reliable chronological order.
    if (matches.length !== 1 || !final(matches[0])) return fromRecord();
    const game = matches[0];
    if (game.winner === "TIE") return streak;
    const type = (game.winner === "HOME" ? game.home?.teamId : game.away?.teamId) === teamId ? "WIN" : "LOSS";
    if (streak && streak.type !== type) return streak;
    streak = { type, length: (streak?.length ?? 0) + 1 };
  }
  return streak;

  function fromRecord(): Streak | undefined {
    // Once a current/future result exists, standings may already include it.
    // Without complete history, its inclusion cannot be determined safely.
    if (schedule.some(game => (game.matchupPeriodId ?? 0) >= period && final(game))) return undefined;
    const record = data.teams.find(team => team.id === teamId)?.record?.overall;
    if ((record?.streakType !== "WIN" && record?.streakType !== "LOSS")
      || !Number.isInteger(record.streakLength) || record.streakLength! <= 0 || record.streakLength! >= period) return undefined;
    if (streak && (record.streakType !== streak.type || record.streakLength! < streak.length)) return undefined;
    return { type: record.streakType, length: record.streakLength! };
  }
}
