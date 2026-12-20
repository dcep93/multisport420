const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { JSDOM } = require("../app/node_modules/jsdom");
const manifest = require("./manifest.json");

// Exercise the shipped registrations, not just a controller loaded by hand.
function player(slug, ancestors = ["https://multisport420.web.app"], host = "taifood-blog.asia") {
  const url = `https://${host}/embed/nfl/2026-12-20/${slug}`;
  const dom = new JSDOM("<video></video>", { url, runScripts: "outside-only" });
  const { window } = dom;
  const observers = [];
  const NativeObserver = window.MutationObserver;
  window.MutationObserver = class extends NativeObserver {
    constructor(callback) { super(callback); observers.push(this); }
  };
  Object.defineProperty(window.location, "ancestorOrigins", { value: ancestors });
  const playCalls = [];
  window.HTMLMediaElement.prototype.play = function () {
    playCalls.push({ muted: this.muted });
    return Promise.resolve();
  };
  const originalOpen = window.open;
  const messages = [];
  window.postMessage = message => messages.push(message);
  for (const registration of manifest.content_scripts) {
    const matches = registration.matches.some(pattern => {
      const regex = pattern.split("*").map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
      return new RegExp(`^${regex}$`).test(url);
    });
    if (matches) for (const script of registration.js ?? []) {
      window.eval(fs.readFileSync(`${__dirname}/${script}`, "utf8"));
    }
  }
  return {
    video: window.document.querySelector("video"), messages, playCalls,
    popupGuardActive: window.open !== originalOpen,
    mute(muted) {
      window.dispatchEvent(new window.MessageEvent("message", {
        data: { source: "multisport420-app", type: "multisport420:set-muted", muted },
      }));
    },
    restart(event, providerMuted) {
      const video = window.document.querySelector("video");
      video.muted = providerMuted;
      video.dispatchEvent(new window.Event(event));
    },
    close() { observers.forEach(observer => observer.disconnect()); window.close(); },
  };
}

test("streamer.st starts both primary feeds muted and follows spotlight changes", () => {
  const first = player("mia-gb", undefined, "streamer.st");
  const second = player("ind-ten_540p", undefined, "streamer.st");
  try {
    for (const stream of [first, second]) {
      assert.deepEqual(stream.playCalls, [{ muted: true }]);
      assert.equal(stream.video.autoplay, true);
      assert.equal(stream.popupGuardActive, true);
      assert.ok(stream.messages.some(message => message.type === "multisport420:audio-ready"));
    }
    first.mute(false);
    assert.deepEqual([first.video.muted, second.video.muted], [false, true]);
    first.mute(true);
    second.mute(false);
    second.restart("playing", true);
    assert.deepEqual([first.video.muted, second.video.muted], [true, false]);
  } finally {
    first.close();
    second.close();
  }
});

test("streamer.st stays untouched outside Multisport420", () => {
  for (const ancestors of [[], ["https://other.example"]]) {
    const stream = player("mia-gb", ancestors, "streamer.st");
    try {
      stream.mute(true);
      assert.deepEqual(stream.playCalls, []);
      assert.equal(stream.video.muted, false);
      assert.equal(stream.popupGuardActive, false);
    } finally { stream.close(); }
  }
});

test("live provider registrations keep only the selected game audible", () => {
  const bills = player("bal-buf");
  const bengals = player("ten-cin_540p");
  try {
    for (const stream of [bills, bengals]) {
      assert.equal(stream.video.muted, true, "new embedded streams must start muted");
      assert.ok(stream.messages.some(message => message.type === "multisport420:audio-ready"));
    }
    bills.mute(false);
    assert.equal(bills.video.muted, false);
    assert.equal(bengals.video.muted, true);
    bills.mute(true);
    bengals.mute(false);
    assert.equal(bills.video.muted, true);
    assert.equal(bengals.video.muted, false);
    bengals.mute(true);
    assert.equal(bengals.video.muted, true);
  } finally {
    bills.close();
    bengals.close();
  }
});

test("new provider registration leaves standalone player audio unchanged", () => {
  const standalone = player("bal-buf", []);
  try {
    standalone.mute(true);
    assert.equal(standalone.video.muted, false);
    assert.equal(standalone.messages.length, 0);
  } finally { standalone.close(); }
});

test("same-element recovery restores the latest audio choice at each playback stage", () => {
  const stream = player("bal-buf");
  try {
    const original = stream.video;
    for (const muted of [true, false, true]) {
      stream.mute(muted);
      for (const event of ["loadstart", "loadedmetadata", "canplay", "play", "playing"]) {
        stream.restart(event, !muted);
        assert.equal(stream.video, original);
        assert.equal(stream.video.muted, muted, `${event} must restore the latest app mute state`);
      }
    }
  } finally { stream.close(); }
});

test("recovery handling does not override native volume controls between restarts", () => {
  const stream = player("bal-buf");
  try {
    stream.mute(false);
    stream.restart("volumechange", true);
    assert.equal(stream.video.muted, true);
    stream.mute(true);
    stream.restart("volumechange", false);
    assert.equal(stream.video.muted, false);
  } finally { stream.close(); }
});
