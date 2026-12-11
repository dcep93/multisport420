export type MatchupPeriod = { id: number; weeks: number[] };
const finite = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null;
const positiveInteger = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

/** Requested scoring weeks take precedence over ESPN's season-wide current status. */
export function matchupPeriod(data: { scoringPeriodId: number; status?: { currentMatchupPeriod?: number }; settings?: { scheduleSettings?: { matchupPeriods?: Record<string, unknown> } } }): MatchupPeriod {
  const week = data.scoringPeriodId;
  const periods = Object.entries(data.settings?.scheduleSettings?.matchupPeriods ?? {}).flatMap(([key, value]) => {
    const id = Number(key);
    return positiveInteger(id) && Array.isArray(value) && value.length && value.every(positiveInteger)
      ? [{ id, weeks: [...new Set<number>(value)].sort((a, b) => a - b) }] : [];
  });
  const matching = periods.filter(period => period.weeks.includes(week));
  if (matching.length === 1) return matching[0];
  const id = positiveInteger(data.status?.currentMatchupPeriod) ? data.status.currentMatchupPeriod : week;
  // Outside the schedule (e.g. the offseason), retain the selected matchup's range.
  return periods.find(period => period.id === id) ?? { id, weeks: [week] };
}

export function matchupLabel(week: number, weeks: number[] = [week]): string {
  if (weeks.length < 2) return `Week ${week}`;
  const position = weeks.indexOf(week);
  return `Weeks ${weeks[0]}–${weeks.at(-1)}${position >= 0 ? ` · Week ${position + 1}/${weeks.length}` : ""}`;
}

function futureProjection(data: any, side: any, year: number, week: number): number | null {
  const entries = (side.rosterForCurrentScoringPeriod ?? data.teams.find((team: any) => team.id === side.teamId)?.roster)?.entries;
  if (!Array.isArray(entries)) return null;
  const seen = new Set<number>();
  let total = 0;
  for (const entry of entries) {
    const slot = entry?.lineupSlotId;
    if (!Number.isSafeInteger(slot) || slot < 0) return null;
    if (slot === 20 || slot === 21) continue;
    const id = entry.playerId ?? entry.playerPoolEntry?.player?.id;
    if (!Number.isSafeInteger(id) || seen.has(id)) return null;
    seen.add(id);
    const supplemental = (data.scoreboardDetails?.players ?? []).filter((pool: any) => (pool.player?.id ?? pool.id) === id);
    const stats = [...(entry.playerPoolEntry?.player?.stats ?? []), ...supplemental.flatMap((pool: any) => pool.player?.stats ?? [])];
    const rows = stats.filter((stat: any) => stat.seasonId === year && stat.scoringPeriodId === week && stat.statSourceId === 1 && stat.statSplitTypeId === 1);
    const projection = finite(rows[0]?.appliedTotal);
    if (projection === null || !rows.every((row: any) => finite(row.appliedTotal) === projection)) return null;
    total += projection;
  }
  return finite(total);
}

/** Live totals already include completed weeks. Add only weeks still in the future. */
export function matchupTotals(data: any, side: any, year: number, weeks: number[], baseline: number | null): { score: number | null; projected: number | null; weeklyProjected?: number | null; warnings: string[] } {
  let score = finite(side.totalPointsLive);
  let projected = baseline;
  const warnings: string[] = [];
  if (weeks.length < 2) return { score, projected, warnings };
  // In the first week only, the live/optimized baseline has no prior-week carryover.
  const weekly = data.scoringPeriodId === weeks[0] ? { weeklyProjected: baseline } : {};
  if (score === null) {
    const elapsed = weeks.filter(week => week <= data.scoringPeriodId);
    const scores = elapsed.map(week => finite(side.pointsByScoringPeriod?.[week]));
    const adjustment = side.adjustment === undefined ? 0 : finite(side.adjustment);
    score = elapsed.length && adjustment !== null && scores.every(value => value !== null)
      ? finite(scores.reduce<number>((sum, value) => sum + value!, adjustment)) : null;
    if (score === null) warnings.push("Full-matchup actual scores are incomplete; win probabilities are unavailable.");
  }
  for (const week of weeks.filter(week => week > data.scoringPeriodId)) {
    const future = futureProjection(data, side, year, week);
    if (future === null) {
      projected = null;
      warnings.push(`Week ${week} projections are missing or incomplete; full-matchup projections and full-matchup win probabilities are unavailable.`);
    } else if (projected !== null) projected = finite(projected + future);
  }
  if (baseline === null) warnings.push("Current live projections are missing; full-matchup projections and full-matchup win probabilities are unavailable.");
  return { score, projected, warnings, ...weekly };
}
