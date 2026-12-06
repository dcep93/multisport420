import { expect, test } from "@playwright/test";

test("temporary scoreboard has three bubbles, percentages, and spotlight player details", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => { if (errors.length < 3) errors.push(error.stack ?? error.message); });
  const names: Record<number, string> = {
    2: "Crystal Showers FC", 7: "Offensive Hairlines",
    10: "Operation Epstein's Fury", 9: "Sunday Night Reffing",
  };
  const teams = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: names[i + 1] ?? `Team ${i + 1}` }));
  const side = (id: number) => ({ teamId: id, totalPointsLive: 80 + id,
    totalProjectedPointsLive: 115 + id, rosterForCurrentScoringPeriod: { entries: [{
      playerId: id, lineupSlotId: 0, playerPoolEntry: { appliedStatTotal: 10 + id,
        player: { id, fullName: `Quarterback ${id}`, defaultPositionId: 1, stats: [
          { seasonId: 2026, scoringPeriodId: 2, statSourceId: 1, statSplitTypeId: 1, appliedTotal: 25 },
        ] },
      },
    }] } });
  const data = { id: 203836968, scoringPeriodId: 2, status: { currentMatchupPeriod: 2 },
    settings: { name: "Three bubble fixture" }, teams,
    schedule: [[2, 9], [7, 10], [1, 3], [4, 5], [6, 8]].flatMap(([a, b]) => [
      { matchupPeriodId: 1, home: { teamId: a, totalPoints: a === 10 ? 150 : 140 },
        away: { teamId: b, totalPoints: b === 10 ? 150 : 140 } },
      { matchupPeriodId: 2, home: side(a), away: side(b) },
    ]),
  };
  await page.addInitScript(data => {
    Object.defineProperty(window, "chrome", { configurable: true, value: { runtime: {
      sendMessage: (_id: string, _payload: unknown, callback: (value: unknown) => void) =>
        callback({ fetched: 1, year: 2026, fetchedAt: Date.now(), data }),
    } } });
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.dataset.multisport420ExtensionId = "fixture";
    });
  }, data);
  await page.route("https://site.api.espn.com/**", route => route.fulfill({ json: { events: [] } }));

  for (const compact of [true, false]) {
    await page.goto(`/tests/fixtures/temporaryScoreboard.html${compact ? '?compact' : ''}`);
    const cards = page.locator('.scoreboard-card');
    await expect(cards, errors.join('\n')).toHaveCount(3);
    await expect(cards.nth(0)).toHaveAttribute('aria-label', /Crystal Showers FC versus Sunday Night Reffing/);
    await expect(cards.nth(1)).toHaveAttribute('aria-label', /Offensive Hairlines versus Operation Epstein's Fury/);
    await expect(cards.nth(2)).toHaveAttribute('aria-label', /Operation Epstein's Fury versus Sunday Night Reffing/);
    for (const card of await cards.all()) {
      await expect(card).toContainText(/\d+\.\d{2}%/);
    }
    await expect(cards.nth(2)).toContainText('Points For');
    if (compact) {
      await expect(page.getByRole('table')).toHaveCount(0);
      const fits = await cards.evaluateAll(elements => elements.every(element => {
        const card = element.getBoundingClientRect();
        return Array.from(element.querySelectorAll('.scoreboard-points, .scoreboard-probability')).every(child => {
          const box = child.getBoundingClientRect();
          return box.top >= card.top && box.bottom <= card.bottom && box.left >= card.left && box.right <= card.right;
        });
      }));
      expect(fits).toBe(true);
    } else {
      for (const [index, ids] of [[2, 9], [7, 10], [10, 9]].entries()) {
        for (const id of ids) await expect(cards.nth(index)).toContainText(`Quarterback ${id}`);
      }
      await expect(cards.nth(2)).toContainText(/previous weeks/i);
      await expect(cards.nth(2)).toContainText('150.00');
      await expect(cards.nth(2)).toContainText('140.00');
      const baseline = cards.nth(2).locator('.scoreboard-points-for-baseline');
      await expect(baseline).toBeVisible();
      expect(await baseline.evaluate(row => row.parentElement?.firstElementChild === row)).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});
