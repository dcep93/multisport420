import type { Team } from "./data";
import type { RosterPlayer } from "./players";

const reserve = (player: RosterPlayer) => player.slotId === 20 || player.slotId === 21;

/** Display the forecast's assignment without changing ESPN roster or scoring data. */
export function rosterDisplay(team: Team): { players: RosterPlayer[]; label: string } {
  const players = team.players ?? [];
  const original = { players, label: "ESPN lineup" };
  const lineup = team.projectedLineup;
  if (!players.length || !lineup || lineup.warning || (!lineup.players.length && !lineup.emptySlots.length)) return original;

  const roster = new Map(players.map(player => [player.id, player]));
  const picks = new Map(lineup.players.map(player => [player.id, player]));
  if (roster.size !== players.length || picks.size !== lineup.players.length) return original;
  for (const pick of picks.values()) {
    const player = roster.get(pick.id);
    if (!player || player.slotId === 21 || !Number.isSafeInteger(pick.slotId) || pick.slotId < 0
      || pick.slotId === 20 || pick.slotId === 21 || !pick.slot.trim()
      || (pick.locked && pick.slotId !== player.slotId)) return original;
  }

  const displayed = players.map(player => {
    const pick = picks.get(player.id);
    if (pick) return { ...player, slotId: pick.slotId, slot: pick.slot };
    return player.slotId === 21 ? player : { ...player, slotId: 20, slot: "Bench" };
  }).sort((a, b) => Number(reserve(a)) - Number(reserve(b)) || a.slotId - b.slotId || a.id - b.id);
  return { players: displayed, label: "Projected lineup" };
}
