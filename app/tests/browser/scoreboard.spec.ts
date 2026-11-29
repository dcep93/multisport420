import { chromium, expect, test } from "@playwright/test";
import path from "node:path";

test("native scoreboard uses the Multisport extension and fits a compact panel", async () => {
  test.setTimeout(60_000);
  const extension = path.resolve("../extension");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1280, height: 900 },
  });
  context.setDefaultTimeout(10_000);
  try {
    let fetches = 0;
    const requests: string[] = [];
    context.on("request", request => requests.push(request.url()));
    await context.route("https://mystique-api.fantasy.espn.com/**", route => route.fulfill({ contentType: "image/jpg",
      body: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKKAKIP/2Q==", "base64") }));
    await context.route("https://team-icons.example.test/**", route => {
      const index = Number(new URL(route.request().url()).pathname.slice(1));
      if (index === 3) return route.fulfill({ status: 404, body: "Missing icon" });
      return route.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="${index % 2 ? '#36454a' : '#4b414b'}"/><text x="40" y="49" fill="#e0e7ed" font-family="sans-serif" font-size="27" text-anchor="middle">${['A','B','C','D','E','F'][index]}</text></svg>` });
    });
    await context.route("https://site.api.espn.com/**", route => {
      if (!new URL(route.request().url()).searchParams.has("week")) return route.fulfill({ json: { events: [] } });
      return route.fulfill({ json: { season: { year: 2026, type: 2 }, week: { number: 1 }, events: [
        { id: "401873015", competitions: [{ status: { type: { state: "in" } }, situation: { possession: "1", isRedZone: false },
          competitors: [{ team: { id: "1" } }, { team: { id: "3" } }] }] },
        { competitions: [{ status: { type: { state: "in" } }, situation: { possession: "4", isRedZone: true },
          competitors: [{ team: { id: "4" } }, { team: { id: "5" } }] }] },
        { competitions: [{ status: { type: { state: "post", completed: true } },
          competitors: [{ team: { id: "2" } }, { team: { id: "6" } }] }] },
      ] } });
    });
    await context.route("https://proxy420.appspot.com/**", route => {
      const target = (route.request().postDataJSON() as { url: string }).url;
      return route.fulfill({ contentType: "text/html", body: target.includes("/watch/")
        ? '<iframe id="main-player" src="https://player.example.test/video"></iframe>'
        : `<div class="events-list"><div class="event-card" data-start-ts="${Math.floor(Date.now() / 1000)}" onclick="window.location.href='/watch/1'">
          <span class="event-league">NFL</span><span class="event-title">Fixture game</span></div></div>` });
    });
    await context.route("https://player.example.test/**", route => route.fulfill({ contentType: "text/html", body: "Fixture stream" }));
    await context.route("https://fantasy.espn.com/football/**", route => route.fulfill({
      contentType: "text/html", body: "<h1>ESPN league fixture</h1>",
    }));
    const names = ["Jalen Hurts", "Jahmyr Gibbs", "Drake London", "George Kittle", "Ka’imi Fairbairn", "Steelers D/ST"];
    const positions = [1, 2, 3, 4, 5, 16];
    const players = Array.from({ length: 48 }, (_, i) => ({
      id: i + 1, onTeamId: i < 16 ? 1 : 0,
      player: { id: i + 1, proTeamId: i + 1, defaultPositionId: positions[i % 6],
        fullName: i < 6 ? names[i] : `Player ${i + 1}`, stats: [
          { seasonId: 2026, scoringPeriodId: 1, statSourceId: 0, statSplitTypeId: 1, appliedTotal: 30 - i / 2 },
          { seasonId: 2026, scoringPeriodId: 1, statSourceId: 1, statSplitTypeId: 1, appliedTotal: 32 - i / 2 },
          { seasonId: 2026, scoringPeriodId: 0, statSourceId: 0, statSplitTypeId: 0, appliedTotal: 80 - i / 2 },
        ] },
    }));
    const entries = players.slice(0, 16).map((pool, i) => ({ playerId: pool.id,
      lineupSlotId: i < 10 ? [0, 2, 4, 6, 17, 16][i % 6] : i === 15 ? 21 : 20,
      playerPoolEntry: { ...pool, lineupLocked: i === 0, appliedStatTotal: 30 - i / 2 },
    }));
    await context.route("https://lm-api-reads.fantasy.espn.com/**", route => {
      const view = new URL(route.request().url()).searchParams.get("view");
      if (view === "kona_playercard") return route.fulfill({ json: { players, totalPlayers: players.length } });
      if (view === "proTeamSchedules_wl") return route.fulfill({ json: { settings: { proTeams: [
        { id: 1, proGamesByScoringPeriod: { 1: [{ statsOfficial: false }] } },
        { id: 2, proGamesByScoringPeriod: { 1: [{ statsOfficial: true }] } },
      ] } } });
      fetches++;
      return route.fulfill({ json: {
        id: 123, scoringPeriodId: 1, settings: { name: "Native scoreboard fixture" },
        teams: ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"].map((name, i) => ({ id: i + 1, name,
          ...(i === 2 ? {} : { logo: i === 0 ? "https://mystique-api.fantasy.espn.com/apis/v1/domains/lm/images/alpha" : `https://team-icons.example.test/${i}` }),
          roster: { entries }, record: { overall: { wins: i, losses: 5 - i } } })),
        schedule: [0, 1, 2].map(i => ({ matchupPeriodId: 1,
          home: { teamId: i * 2 + 1, totalPointsLive: 80 + fetches, totalProjectedPointsLive: 120 + i },
          away: { teamId: i * 2 + 2, totalPointsLive: 75, totalProjectedPointsLive: 110 + i },
        })),
      } });
    });
    const espn = await context.newPage();
    await espn.goto("https://fantasy.espn.com/football/team?leagueId=123&seasonId=2026");
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("http://localhost:4173/#Fantasy420Scoreboard");
    await expect(page.getByRole("heading", { name: "Alpha", exact: true })).toBeVisible();
    // Layout coverage should not wait for the configured live-score delay.
    await page.getByRole("textbox", { name: "log delay ms", exact: true }).fill("0");
    expect(fetches).toBe(1);
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(page.locator(".scoreboard-page")).toHaveCSS("scrollbar-width", "none");
    expect(await page.evaluate(() => document.documentElement.dataset.multisport420ExtensionId)).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.dataset.fantasy420ExtensionId)).toBeUndefined();

    const panel = page.locator(".native-scoreboard-container");
    await expect(page.locator(".scoreboard-spotlight")).toHaveCount(1);
    await expect(page.getByRole("img", { name: "Alpha icon" })).toHaveJSProperty("naturalWidth", 1);
    await expect(page.getByRole("img", { name: "Alpha icon" })).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
    await expect(page.getByRole("img", { name: "Charlie icon" })).toHaveText("C");
    await expect(page.getByRole("img", { name: "Delta icon" })).toHaveText("D");
    await expect(page.getByLabel("1 consecutive fantasy win if Alpha wins this week")).toHaveText("👑");
    await expect(page.locator('.scoreboard-team[aria-label="Alpha"] .scoreboard-team-record')).toHaveText("0–5");
    expect(await page.locator(".scoreboard-team-heading").evaluateAll(headings => headings.every(heading => {
      const name = heading.querySelector("h2")!.getBoundingClientRect();
      const record = heading.querySelector(".scoreboard-team-record")!.getBoundingClientRect();
      return record.left >= name.right && record.top < name.bottom && record.bottom > name.top;
    }))).toBe(true);
    const roster = page.getByRole("table", { name: "Alpha versus Bravo players" });
    await expect(roster.locator("tbody tr")).toHaveCount(16);
    await expect(roster.getByRole("row", { name: /Jalen Hurts/ }).getByTitle("Player projection").first()).toBeVisible();
    await expect(roster.getByRole("row", { name: /Jahmyr Gibbs/ }).getByTitle("Player projection")).toHaveCount(0);
    await expect(roster.getByRole("row", { name: /Player 11/ })).toContainText("Bench");
    await expect(roster.getByRole("row", { name: /Jalen Hurts/ }).locator(".scoreboard-player-possession")).toHaveCount(4);
    await expect(roster.getByRole("row", { name: /Drake London/ }).locator(".scoreboard-player-playing")).toHaveCount(4);
    await expect(roster.getByRole("row", { name: /George Kittle/ }).locator(".scoreboard-player-red-zone")).toHaveCount(4);
    await expect(roster.getByRole("row", { name: /Jahmyr Gibbs/ }).locator('.scoreboard-player-playing, .scoreboard-player-possession, .scoreboard-player-red-zone')).toHaveCount(0);
    await expect(page.getByLabel("1 consecutive fantasy loss if Bravo loses this week")).toHaveText("🫘");
    await expect(page.getByRole("complementary", { name: "Weekly player leaders" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Unowned · All positions" }).locator("li")).toHaveCount(5);
    await expect(page.getByRole("region", { name: "QB", exact: true }).locator("li")).toHaveCount(5);
    const paired = await page.locator(".scoreboard-teams").first().locator(".scoreboard-team").evaluateAll(teams => {
      const [a, b] = teams.map(team => team.getBoundingClientRect());
      return a.top === b.top && a.right <= b.left;
    });
    expect(paired).toBe(true);
    const centeredIcons = () => page.locator(".scoreboard-paired .scoreboard-teams").evaluateAll(headers => headers.every(header => {
      const bounds = header.getBoundingClientRect();
      const icons = header.querySelector(".scoreboard-matchup-icons")!.getBoundingClientRect();
      const probability = header.querySelector(".scoreboard-matchup-probability")!.getBoundingClientRect();
      const teams = Array.from(header.querySelectorAll(".scoreboard-team")).map(team => team.getBoundingClientRect());
      return Math.abs((icons.left + icons.right) / 2 - (bounds.left + bounds.right) / 2) < 1
        && teams[0].right <= icons.left && icons.right <= teams[1].left
        && probability.top >= icons.bottom && probability.bottom <= bounds.bottom
        && Math.abs((probability.left + probability.right) / 2 - (icons.left + icons.right) / 2) < 1;
    }));
    expect(await centeredIcons()).toBe(true);
    expect(await roster.locator("tbody tr").first().evaluate(row => {
      const cells = Array.from(row.children).map(cell => cell.getBoundingClientRect());
      return cells.length === 5 && cells.every((cell, i) => i === 0 || cell.left >= cells[i - 1].right - 1);
    })).toBe(true);
    await panel.screenshot({ path: "test-results/native-scoreboard-spotlight.png" });
    // Narrow spotlight keeps teams horizontal and puts rankings below them.
    await panel.evaluate(element => { element.style.width = "640px"; element.style.height = "500px"; });
    expect(await centeredIcons()).toBe(true);
    expect(await page.locator(".scoreboard-workspace").evaluate(element => {
      const strip = element.querySelector(".scoreboard-strip")!.getBoundingClientRect();
      const leaders = element.querySelector(".scoreboard-leaderboards")!.getBoundingClientRect();
      return leaders.top >= strip.bottom && element.scrollWidth <= element.clientWidth;
    })).toBe(true);
    expect(await roster.evaluate(element => {
      const table = element.getBoundingClientRect();
      return Array.from(element.querySelectorAll("td")).every(cell => cell.getBoundingClientRect().right <= table.right + 1);
    })).toBe(true);
    await panel.screenshot({ path: "test-results/native-scoreboard-narrow.png" });
    await panel.evaluate(element => { element.style.removeProperty("width"); element.style.removeProperty("height"); });

    // A second actual screen makes the scoreboard secondary; verify the prop
    // transition through Multiscreen rather than only overriding CSS classes.
    await page.getByLabel("categories", { exact: true }).selectOption("NFL");
    await page.locator(".stream-toggle").filter({ hasText: "Fixture game" }).click();
    await page.getByRole("button", { name: /Focus screen .*Fixture game/ }).click();
    await expect(page.locator(".scoreboard-compact")).toHaveCount(1);
    await expect(page.locator(".scoreboard-team-record")).toHaveCount(0);
    await expect(page.locator(".scoreboard-matchup-icons, .scoreboard-crowns")).toHaveCount(0);
    await expect(page.locator(".scoreboard-leaderboards")).toHaveCount(0);
    // Hidden score labels must stay inside the scrolling strip. Otherwise their
    // absolute positions enlarge the outer screen, letting it scroll into blank space.
    const screen = page.locator(".screen-focus").filter({ has: panel });
    for (const width of [320, 180, 534]) {
      await screen.evaluate((element, width) => { element.style.width = `${width}px`; }, width);
      await expect(page.locator(".scoreboard-strip")).toBeVisible();
      for (const fraction of [0, 0.5, 1]) {
        await page.locator(".scoreboard-strip").evaluate((element, fraction) => {
          element.scrollLeft = fraction * (element.scrollWidth - element.clientWidth);
        }, fraction);
        expect(await screen.evaluate(element => {
          element.scrollLeft = 200;
          return { excessWidth: element.scrollWidth - element.clientWidth, left: element.scrollLeft };
        })).toEqual({ excessWidth: 0, left: 0 });
      }
    }
    await screen.evaluate(element => { element.style.removeProperty("width"); });
    await panel.evaluate(element => {
      element.style.width = "400px";
      element.style.height = "110px";
    });
    await expect(page.locator(".scoreboard-strip")).toHaveCSS("height", "110px");
    const geometry = await page.locator(".scoreboard-strip").evaluate(element => {
      const strip = element.getBoundingClientRect();
      return { overflow: element.scrollWidth > element.clientWidth,
        textFits: Array.from(element.querySelectorAll("h2, p")).every(item => {
          const box = item.getBoundingClientRect();
          return box.top >= strip.top && box.bottom <= strip.bottom;
        }),
      };
    });
    expect(geometry).toEqual({ overflow: true, textFits: true });
    await expect(page.locator(".scoreboard-compact-matchup").first().locator(":scope > *")).toHaveCount(5);
    await panel.screenshot({ path: "test-results/native-scoreboard-110px.png" });
    await page.mouse.move(0, 0);
    await expect.poll(() => page.locator(".scoreboard-strip").evaluate(element => element.scrollLeft), { timeout: 9000 }).toBeGreaterThan(0);

    await page.getByRole("button", { name: "Focus screen (1) Fantasy scoreboard" }).click();
    await panel.evaluate(element => { element.style.removeProperty("width"); element.style.removeProperty("height"); });
    await page.getByRole("button", { name: "Refresh screen (1) Fantasy scoreboard" }).click();
    await expect.poll(() => fetches).toBe(2);
    await page.locator(".scoreboard-controls").scrollIntoViewIfNeeded();
    await page.getByLabel("Mode").selectOption("guillotine");
    await expect(page.locator(".scoreboard-elimination")).toHaveCount(6);
    await expect(page.locator(".scoreboard-team-record")).toHaveCount(6);
    expect(fetches).toBe(2);
    await page.getByRole("button", { name: "Pause scrolling", exact: true }).click();
    await expect(page.getByRole("button", { name: "Resume scrolling", exact: true })).toBeVisible();
    await context.route("https://www.espn.com/nfl/boxscore/**", route => route.fulfill({
      contentType: "text/html", body: "<h1>NFL boxscore destination</h1>",
    }));
    const originalUrl = page.url();
    const [playerPage] = await Promise.all([
      page.waitForEvent("popup"),
      page.getByRole("link", { name: "Jalen Hurts", exact: true }).first().click(),
    ]);
    await playerPage.waitForLoadState();
    expect(playerPage.url()).toBe("https://www.espn.com/nfl/boxscore/_/gameId/401873015");
    expect(page.url()).toBe(originalUrl);
    await playerPage.close();
    // Verify the actual polling cadence through the installed extension bridge.
    await expect.poll(() => fetches, { timeout: 32_000 }).toBeGreaterThanOrEqual(3);
    expect(requests.some(url => url.includes("fantasy420.web.app"))).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
