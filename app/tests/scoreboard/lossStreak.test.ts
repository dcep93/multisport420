import { expect, it } from "vitest";
import { currentStreak } from "../../src/app_x/scoreboard/lossStreak";

const game = (week: number, winner: string, reverse = false) => ({ matchupPeriodId: week, winner,
  home: { teamId: reverse ? 2 : 1 }, away: { teamId: reverse ? 1 : 2 } });
const league = (schedule: ReturnType<typeof game>[]) => ({ teams: [{ id: 1 }, { id: 2 }], schedule });

it.each([false, true])("counts actual trailing wins and losses from either side (reverse=%s)", reverse => {
  const data = league([game(1, "HOME", reverse), game(2, "AWAY", reverse), game(3, "HOME", !reverse), game(4, "UNDECIDED")]);
  expect(currentStreak(data, reverse ? 2 : 1, 4)).toEqual({ type: "LOSS", length: 2 });
  expect(currentStreak(data, reverse ? 1 : 2, 4)).toEqual({ type: "WIN", length: 2 });
});

it("counts finalized current results once and ignores future results and duplicate rows", () => {
  const data = league([game(1, "AWAY"), game(2, "HOME"), game(3, "AWAY", true), game(3, "AWAY", true),
    game(4, "HOME"), game(4, "HOME"), game(5, "AWAY")]);
  expect(currentStreak(data, 1, 4)).toEqual({ type: "WIN", length: 3 });
  expect(currentStreak(data, 2, 4)).toEqual({ type: "LOSS", length: 3 });
});

it("breaks either streak on a tie, including a finalized current tie", () => {
  const data = league([game(1, "AWAY"), game(2, "TIE"), game(3, "AWAY"), game(4, "UNDECIDED")]);
  expect(currentStreak(data, 1, 4)).toEqual({ type: "LOSS", length: 1 });
  expect(currentStreak(data, 2, 4)).toEqual({ type: "WIN", length: 1 });
  data.schedule[3].winner = "TIE";
  expect(currentStreak(data, 1, 4)).toBeUndefined();
  expect(currentStreak(data, 2, 4)).toBeUndefined();
});

it("skips home and away byes without extending or breaking the streak", () => {
  const data = { teams: [{ id: 1 }], schedule: [game(1, "HOME"), { matchupPeriodId: 2, away: { teamId: 1 } },
    game(3, "AWAY", true), { matchupPeriodId: 4, winner: "HOME", home: { teamId: 1 } }] };
  expect(currentStreak(data, 1, 4)).toEqual({ type: "WIN", length: 2 });
  expect(currentStreak({ ...data, schedule: [{ matchupPeriodId: 1, home: { teamId: 1 } }] }, 1, 1)).toBeUndefined();
});

it("does not invent a streak before any completed result, but counts a finalized week one", () => {
  for (const schedule of [[], [game(1, "UNDECIDED")], [game(2, "HOME")]]) {
    expect(currentStreak(league(schedule), 1, 1)).toBeUndefined();
  }
  expect(currentStreak(league([game(1, "HOME")]), 1, 1)).toEqual({ type: "WIN", length: 1 });
});

it.each(["WIN", "LOSS"])("uses validated %s standings only before a finalized current result", type => {
  const data = { teams: [{ id: 1, record: { overall: { streakType: type, streakLength: 2 } } }],
    schedule: [game(4, "UNDECIDED")] };
  expect(currentStreak(data, 1, 4)).toEqual({ type, length: 2 });
  data.schedule[0].winner = "HOME";
  expect(currentStreak(data, 1, 4)).toBeUndefined();
});

it.each([
  { streakType: "WIN", streakLength: 0 }, { streakType: "WIN", streakLength: -1 },
  { streakType: "WIN", streakLength: 1.5 }, { streakType: "WIN", streakLength: NaN },
  { streakType: "WIN", streakLength: 4 }, { streakType: "WIN", streakLength: Infinity },
  { streakType: "TIE", streakLength: 1 }, { streakType: "UNKNOWN", streakLength: 1 },
])("rejects invalid standings $streakType/$streakLength", overall => {
  expect(currentStreak({ teams: [{ id: 1, record: { overall } }], schedule: [] }, 1, 4)).toBeUndefined();
});

it("requires reliable history or standings and rejects a record contradicted by the known suffix", () => {
  expect(currentStreak(league([]), 1, 4)).toBeUndefined();
  expect(currentStreak(league([game(2, "HOME"), game(3, "HOME")]), 1, 4)).toBeUndefined();
  expect(currentStreak(league([game(1, "HOME"), game(2, "UNDECIDED"), game(3, "HOME")]), 1, 4)).toBeUndefined();
  const data = { teams: [{ id: 1, record: { overall: { streakType: "WIN", streakLength: 2 } } }],
    schedule: [game(2, "HOME"), game(3, "HOME"), game(4, "UNDECIDED")] };
  expect(currentStreak(data, 1, 4)).toEqual({ type: "WIN", length: 2 });
  data.teams[0].record.overall.streakLength = 1;
  expect(currentStreak(data, 1, 4)).toBeUndefined();
  data.teams[0].record.overall = { streakType: "LOSS", streakLength: 2 };
  expect(currentStreak(data, 1, 4)).toBeUndefined();
});

it("rejects conflicting duplicate results and ambiguous standings with finalized future games", () => {
  expect(currentStreak(league([game(1, "HOME"), game(1, "AWAY")]), 1, 2)).toBeUndefined();
  const data = { teams: [{ id: 1, record: { overall: { streakType: "WIN", streakLength: 2 } } }],
    schedule: [game(4, "UNDECIDED"), game(5, "HOME")] };
  expect(currentStreak(data, 1, 4)).toBeUndefined();
});
