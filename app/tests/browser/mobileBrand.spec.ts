import { expect, test } from "@playwright/test";

test("mobile branding works without installed Comic Sans", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Disabling installed fonts requires Chromium.");
  await page.setViewportSize({ width: 320, height: 640 });
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  await session.send("CSS.setLocalFontsEnabled", { enabled: false });
  await page.route(/https:\/\/[^/]*espn\.com\//, route => route.fulfill({ json: { events: [] } }));
  await page.route("https://proxy420.appspot.com/**", route => route.fulfill({ body: "<div class=\"events-list\"></div>" }));

  for (const [path, selector] of [["/", ".menu-title"], ["/remote", ".remote-brand"]]) {
    await page.goto(path);
    const brand = page.locator(selector);
    await expect(brand).toBeVisible();
    const { root } = await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector });
    await expect.poll(async () => {
      const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
      return fonts.map(font => font.familyName);
    }).toEqual(["Comic Relief"]);
    expect(await brand.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});
