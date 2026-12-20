// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { parseStreamsFromHtml, parseStreamWatchPage } from "../src/app_x/hosts/istreameast/streams";
import { renderIstreameastPlayerDocument } from "../src/app_x/hosts/istreameast/iframe";

afterEach(() => vi.useRealTimers());
const card = `<article class="stream-card upcoming" data-starts="1790295300" data-ends="1790309700" data-live="0"><a href="https://streameasto.cx/live/nfl/2026-09-25/green-bay-packers-vs-atlanta-falcons" class="card-link"><span class="card-cat">NFL</span><h3 class="card-title">Green Bay Packers vs Atlanta Falcons</h3></a></article>`;
const list = (html: string) => `<div class="stream-grid">${html}</div>`;
const encode = (text: string) => btoa(Array.from(text, c => String.fromCharCode(c.charCodeAt(0) ^ 0x4f)).join(""));

describe("StreamEast source compatibility", () => {
  it("uses player schedule timestamps, categories and titles without countdown text", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T17:30:00Z"));
    const row = (start: number) => `<li class="row" data-c="soccer" data-t="${start}">
      <a class="row-link" href="/watch/game-${start}"></a><span class="tag">EPL</span>
      <span class="title"><span class="name">Arsenal vs Manchester United</span><time>13:00 EST</time></span>
    </li>`;
    const html = `<ul id="list" class="list">${row(1797789600)}${row(1797793200)}</ul>`;
    expect(parseStreamsFromHtml(html, [], ["SOCCER"])).toMatchObject([{
      title: "Manchester United @ Arsenal", category: "SOCCER",
      raw_url: "https://streameastol.cx/watch/game-1797789600",
    }]);
    expect(parseStreamsFromHtml(html, [], ["NFL"])).toEqual([]);
  });

  it("reads the current Packers listing, deduplicates it, and retains it beyond the old three-hour cutoff", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-09-25T03:45:00Z"));
    const streams = parseStreamsFromHtml(list(card + card), [], ["NFL"]);
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({ title: "Atlanta Falcons @ Green Bay Packers", category: "NFL", slug: "GreenBayPackers" });
    vi.setSystemTime(new Date("2026-09-25T04:15:00Z"));
    expect(parseStreamsFromHtml(list(card), [], ["NFL"])).toEqual([]);
  });
  it("retains the one-hour upcoming window and rejects other categories", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-09-24T23:30:00Z"));
    expect(parseStreamsFromHtml(list(card), [], ["NFL"])).toHaveLength(1);
    expect(parseStreamsFromHtml(list(card), [], ["MLB"])).toEqual([]);
    vi.setSystemTime(new Date("2026-09-24T22:30:00Z"));
    expect(parseStreamsFromHtml(list(card), [], ["NFL"])).toEqual([]);
  });
  it("supports legacy cards and reports unexpected source pages", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-09-25T00:30:00Z"));
    expect(parseStreamsFromHtml(`<div class="events-list"><div class="event-card" data-start-ts="1790295300" onclick="window.location.href='/game'"><span class="event-league">NFL</span><span class="event-title">Packers vs Falcons</span></div></div>`, [], ["NFL"])).toHaveLength(1);
    expect(() => parseStreamsFromHtml("<h1>Upstream unavailable</h1>", [], ["NFL"])).toThrow("unrecognized page");
    expect(parseStreamsFromHtml(list(""), [], ["NFL"])).toEqual([]);
  });
  it("follows the explicit Watch link and decodes the current player data", () => {
    expect(parseStreamWatchPage('<a href="https://streamseaste.cx/live/game">Watch</a>').watchPageUrl).toBe("https://streamseaste.cx/live/game");
    const encoded = "Jzs7Pzx1YGAqIi0qK2E8O2AqIi0qK2AuKyImIWA/PzliLjsjLiE7LmIpLiMsICE8Yi47Yig9KiohYi0uNmI/LiwkKj08YH4=";
    expect(parseStreamWatchPage(`<div id="player-container" data-e="${encoded}"></div>`).embedPageUrl).toBe("https://embed.st/embed/admin/ppv-atlanta-falcons-at-green-bay-packers/1");
  });
  it("extracts only an iframe URL from encoded markup and rejects executable URLs", () => {
    expect(parseStreamWatchPage(`<div id="player-container" data-e="${encode('<script>throw 1</script><iframe src="https://embed.st/embed/test"></iframe>')}"></div>`).embedPageUrl).toBe("https://embed.st/embed/test");
    expect(parseStreamWatchPage('<iframe id="main-player" src="javascript:alert(1)"></iframe>').embedPageUrl).toBe("");
    expect(parseStreamWatchPage('<div id="player-container" data-e="invalid"></div>').embedPageUrl).toBe("");
    expect(parseStreamWatchPage('<iframe id="main-player" src="/embed/test"></iframe>', "https://streamseaste.cx/live/game").embedPageUrl).toBe("https://streamseaste.cx/embed/test");
  });
  it("permits media without the sandbox rejected by the provider", () => {
    const doc = new DOMParser().parseFromString(renderToStaticMarkup(renderIstreameastPlayerDocument({ _0_fetchedAtMs: 0, _1_rawUrl: "https://streameasto.cx/game", _2_embedPageUrl: "https://embed.st/embed/test" })), "text/html");
    const frame = doc.querySelector("iframe")!;
    expect(frame.hasAttribute("sandbox")).toBe(false);
    expect(frame.getAttribute("allow")).toContain("autoplay");
    expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");
  });
  it("retains provider alternatives, removes duplicates, and rejects unsafe sources", () => {
    const first = "https://embed.st/embed/game/1";
    const second = "https://embed.st/embed/game/2";
    const page = parseStreamWatchPage(`<div id="player-container" data-e="${encode(first)}"></div>
      <button class="stream-btn" data-e="${encode(first)}">Stream 1</button>
      <button class="stream-btn" data-e="${encode(second)}">Stream 2</button>
      <button class="stream-btn" data-e="${encode(second)}">Duplicate</button>
      <button class="server-btn" data-src="javascript:alert(1)">Unsafe</button>
      <button class="stream-btn" data-e="invalid">Invalid</button>`);
    expect(page.embedSources).toEqual([{ label: "Stream 1", url: first }, { label: "Stream 2", url: second }]);
  });
  it("switches only the player, remembers the choice across refresh, and retains mute forwarding", () => {
    const first = "https://embed.st/embed/game/1";
    const second = "https://embed.st/embed/game/2";
    const html = renderToStaticMarkup(renderIstreameastPlayerDocument({
      _0_fetchedAtMs: 0, _1_rawUrl: "https://streamseaste.cx/game?fetchTimeMs=1", _2_embedPageUrl: first,
      _3_embedSources: [{ label: "Stream 1", url: first }, { label: "Stream 2", url: second }],
    }));
    const dom = new JSDOM(html, { url: "https://multisport420.web.app/", runScripts: "outside-only", pretendToBeVisual: true });
    try {
      const { window } = dom;
      const document = window.document;
      window.eval(document.querySelector("script")!.textContent!);
      document.dispatchEvent(new window.Event("DOMContentLoaded"));
      const frame = document.querySelector("iframe")!;
      const buttons = document.querySelectorAll("button");
      const selector = document.querySelector<HTMLElement>(".stream-options")!;
      expect(window.getComputedStyle(selector).display).toBe("none");
      expect(frame.style.height).toBe("100%");
      const showSelector = (visible: boolean, source: Window | null = window.parent as unknown as Window) => {
        window.dispatchEvent(new window.MessageEvent("message", {
          source, data: { source: "multisport420-app", type: "multisport420:set-stream-selector", visible },
        }));
      };
      showSelector(true, null);
      expect(window.getComputedStyle(selector).display).toBe("none");
      showSelector(true);
      expect(window.getComputedStyle(selector).display).toBe("flex");
      buttons[1].click();
      expect(frame.src).toBe(second);
      expect(buttons[1].getAttribute("aria-pressed")).toBe("true");
      expect(buttons[0].getAttribute("aria-pressed")).toBe("false");
      const preferenceKey = "multisport420:stream:https://streamseaste.cx/game";
      expect(window.localStorage.getItem(preferenceKey)).toBe(second);
      showSelector(false);
      expect(window.getComputedStyle(selector).display).toBe("none");
      expect(document.querySelector("iframe")).toBe(frame);
      expect(frame.src).toBe(second);
      const postMessage = vi.spyOn(frame.contentWindow!, "postMessage");
      const message = { source: "multisport420-app", type: "multisport420:set-muted", muted: true };
      window.dispatchEvent(new window.MessageEvent("message", { data: message }));
      frame.dispatchEvent(new window.Event("load"));
      expect(postMessage).toHaveBeenLastCalledWith(message, "*");
      const reloaded = new JSDOM(html.replace("fetchTimeMs=1", "fetchTimeMs=2"), { url: "https://multisport420.web.app/", runScripts: "outside-only" });
      try {
        reloaded.window.localStorage.setItem(preferenceKey, window.localStorage.getItem(preferenceKey)!);
        reloaded.window.eval(reloaded.window.document.querySelector("script")!.textContent!);
        reloaded.window.document.dispatchEvent(new reloaded.window.Event("DOMContentLoaded"));
        expect(reloaded.window.document.querySelector("iframe")!.src).toBe(second);
      } finally { reloaded.window.close(); }
    } finally { dom.window.close(); }
  });
});

it("requests missing audio state after the wrapper listener is installed, before load", () => {
  const html = renderToStaticMarkup(renderIstreameastPlayerDocument({
    _0_fetchedAtMs: 0, _1_rawUrl: "https://streamseaste.cx/game", _2_embedPageUrl: "https://embed.st/embed/game",
  }));
  const dom = new JSDOM(html, { url: "https://multisport420.web.app/", runScripts: "outside-only" });
  try {
    const { window } = dom;
    const frame = window.document.querySelector("iframe")!;
    const child = vi.spyOn(frame.contentWindow!, "postMessage");
    const upstream = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
    window.eval(window.document.querySelector("script")!.textContent!);
    // A command sent before DOMContentLoaded has no listener yet.
    const message = { source: "multisport420-app", type: "multisport420:set-muted", muted: false };
    window.dispatchEvent(new window.MessageEvent("message", { data: message }));
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
    expect(upstream).toHaveBeenCalledWith({ source: "multisport420-app", type: "multisport420:audio-ready" }, "*");
    upstream.mockClear();
    window.dispatchEvent(new window.MessageEvent("message", { source: frame.contentWindow,
      data: { source: "multisport420-app", type: "multisport420:audio-ready" } }));
    expect(upstream).toHaveBeenCalledOnce();
    // The app's reply is forwarded immediately, without waiting for load.
    window.dispatchEvent(new window.MessageEvent("message", { data: message }));
    expect(child).toHaveBeenLastCalledWith(message, "*");
  } finally { dom.window.close(); }
});


describe("keyed stage stream sources", () => {
  const stage = (value: unknown, key = "stream-key") => {
    const payload = typeof value === "string" ? value : JSON.stringify(value);
    const encoded = btoa(Array.from(payload, (char, i) => String.fromCharCode(char.charCodeAt(0) ^ key.charCodeAt(i % key.length))).join(""));
    return `<div id="stage" data-k="${btoa(key)}" data-s="${encoded}"></div>`;
  };
  it("decodes all keyed URLs in order, deduplicates and assigns generic labels", () => {
    const urls = ["https://taifood-blog.asia/embed/nfl/2026-12-10/min-ne", "https://taifood-blog.asia/embed/nfl/2026-12-10/min-ne_540p", "https://strmfree.st/embed/football/minnesota-vikings-vs-new-england-patriots1080p"];
    const result = parseStreamWatchPage(stage([...urls, urls[0]]));
    expect(result.embedPageUrl).toBe(urls[0]);
    expect(result.embedSources).toEqual(urls.map((url, i) => ({ url, label: `Stream ${i + 1}` })));
  });
  it("rejects unsafe URLs, resolves relative URLs, and keeps legacy sources and Watch navigation", () => {
    const result = parseStreamWatchPage(stage(["javascript:alert(1)", "data:text/html,hello", "/embed/one", "https://legacy.example/player"])
      + '<iframe id="main-player" src="https://legacy.example/player"></iframe><a href="/watch">Watch</a>', "https://provider.example/game");
    expect(result.embedSources.map(source => source.url)).toEqual(["https://legacy.example/player", "https://provider.example/embed/one"]);
    expect(result.watchPageUrl).toBe("https://provider.example/watch");
  });
  it.each([stage("not JSON"), stage({ url: "https://example.com" }), stage([42, "https://example.com"]),
    '<div id="stage" data-k="" data-s="W10="></div>', '<div id="stage" data-k="%%%" data-s="%%%"></div>',
    '<div id="stage" data-k="a2V5" data-s="%%%"></div>'])("ignores malformed stage data without losing legacy sources", html => {
    const result = parseStreamWatchPage(html + '<iframe id="main-player" src="https://legacy.example/player"></iframe>');
    expect(result.embedSources).toEqual([{ url: "https://legacy.example/player", label: "Stream 1" }]);
  });
});
