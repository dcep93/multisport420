// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MatchupRoster, Roster } from "../../src/app_x/scoreboard/PlayerDetails";
import type { Team } from "../../src/app_x/scoreboard/data";
import type { RosterPlayer } from "../../src/app_x/scoreboard/players";

afterEach(cleanup);

const player = (id: number, name: string, slotId: number, slot: string, position = slot): RosterPlayer => ({
  id, name, slotId, slot, position, score: id, projected: id + 10, seasonScore: id + 20,
  completed: false, gameId: "401873015", activity: "red-zone",
});
const team = (): Team => ({
  id: 4, name: "Alpha", score: 42, projected: 90,
  players: [
    player(1, "Locked starter", 0, "QB"), player(2, "First WR", 4, "WR"),
    player(3, "Second WR", 4, "WR"), player(4, "Ollie Gordon II", 23, "FLEX", "RB"),
    player(5, "Luther Burden III", 20, "Bench", "WR"), player(6, "Locked bench", 20, "Bench", "RB"),
    player(7, "Injured player", 21, "IR", "TE"),
  ],
  projectedLineup: { projected: 90, emptySlots: [], players: [
    { id: 1, name: "Locked starter", slotId: 0, slot: "QB", projection: 11, locked: true, actual: 1 },
    { id: 2, name: "First WR", slotId: 4, slot: "WR", projection: 12, locked: false, actual: 2 },
    { id: 3, name: "Second WR", slotId: 4, slot: "WR", projection: 13, locked: false, actual: 3 },
    { id: 5, name: "Luther Burden III", slotId: 23, slot: "FLEX", projection: 15, locked: false, actual: 5 },
  ] },
});
const opponent: Team = { id: 2, name: "Bravo", score: 10, projected: 20,
  players: [player(10, "Opponent WR", 4, "WR"), player(11, "Opponent FLEX", 23, "FLEX", "RB")] };
const layouts = ["paired", "single"] as const;
function display(value: Team, layout: typeof layouts[number]) {
  render(layout === "paired" ? <MatchupRoster left={value} right={opponent} /> : <Roster team={value} />);
  return screen.getByRole("table");
}

it.each(layouts)("shows the projected FLEX and reserves once without changing canonical data (%s)", layout => {
  const value = team();
  const before = JSON.stringify(value);
  value.players!.forEach(Object.freeze);
  Object.freeze(value.players);
  value.projectedLineup!.players.forEach(Object.freeze);
  Object.freeze(value.projectedLineup!.players);
  Object.freeze(value.projectedLineup);
  Object.freeze(value);
  const table = display(value, layout);
  const row = (name: string) => within(table).getByRole("row", { name: new RegExp(name) });
  expect(row("Luther Burden III")).toHaveTextContent("FLEX");
  expect(row("Luther Burden III")).not.toHaveClass("scoreboard-bench");
  expect(row("Ollie Gordon II")).toHaveTextContent("Bench");
  expect(row("Ollie Gordon II")).toHaveClass("scoreboard-bench", "scoreboard-reserve-start");
  expect(row("Locked starter")).toHaveTextContent("QB");
  expect(row("Locked starter")).not.toHaveClass("scoreboard-bench");
  expect(row("Locked bench")).toHaveTextContent("Bench");
  expect(row("Injured player")).toHaveTextContent("IR");
  expect(row("First WR")).not.toBe(row("Second WR"));
  expect(row("First WR")).toHaveTextContent("WR");
  expect(row("Second WR")).toHaveTextContent("WR");
  for (const original of value.players!) {
    expect(within(table).getAllByText(original.name)).toHaveLength(1);
    expect(row(original.name)).toHaveTextContent(`${original.score!.toFixed(2)} (${original.projected!.toFixed(2)})`);
  }
  const burden = within(table).getByRole("link", { name: "Luther Burden III" });
  expect(burden).toHaveAttribute("href", "https://www.espn.com/nfl/boxscore/_/gameId/401873015");
  expect(burden).toHaveAttribute("target", "_blank");
  expect(burden.closest(layout === "paired" ? "td" : "tr")).toHaveClass("scoreboard-player-red-zone");
  expect(screen.getByLabelText("Alpha lineup")).toHaveTextContent("Projected lineup");
  if (layout === "paired") {
    expect(screen.getByLabelText("Bravo lineup")).toHaveTextContent("ESPN lineup");
    expect(row("Luther Burden III")).toHaveTextContent("Opponent FLEX");
    expect(row("First WR")).toHaveTextContent("Opponent WR");
    expect(row("Second WR")).not.toHaveTextContent("Opponent WR");
  }
  expect(JSON.stringify(value)).toBe(before);
});

for (const layout of layouts) {
  it.each(["missing", "warning", "unknown player", "duplicate pick", "invalid slot", "reserve slot", "IR pick", "moved lock", "missing slot name", "empty assignment"])(
    "retains ESPN slots for %s optimization (" + layout + ")", reason => {
      const value = team();
      const lineup = value.projectedLineup!;
      if (reason === "missing") delete value.projectedLineup;
      if (reason === "warning") lineup.warning = "Missing weekly projections.";
      if (reason === "unknown player") lineup.players[3].id = 999;
      if (reason === "duplicate pick") lineup.players.push({ ...lineup.players[3] });
      if (reason === "invalid slot") lineup.players[3].slotId = NaN;
      if (reason === "reserve slot") lineup.players[3].slotId = 20;
      if (reason === "IR pick") lineup.players[3].id = 7;
      if (reason === "moved lock") lineup.players[0].slotId = 23;
      if (reason === "missing slot name") lineup.players[3].slot = "";
      if (reason === "empty assignment") lineup.players = [];
      const table = display(value, layout);
      expect(within(table).getByRole("row", { name: /Luther Burden III/ })).toHaveTextContent("Bench");
      expect(within(table).getByRole("row", { name: /Ollie Gordon II/ })).toHaveTextContent("FLEX");
      expect(screen.getByLabelText("Alpha lineup")).toHaveTextContent("ESPN lineup");
    },
  );
}
