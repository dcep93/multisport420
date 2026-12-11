(() => {
  const HOST_HOSTNAMES = new Set(["localhost", "multisport420.web.app"]);
  const APP_MESSAGE_SOURCE = "multisport420-app";
  const SET_MUTED = "multisport420:set-muted";
  const TOGGLE_MUTE = "multisport420:toggle-mute";
  const READY_EVENTS = ["loadedmetadata", "loadeddata", "canplay", "canplaythrough"];
  const MAX_PLAY_ATTEMPTS = 6;
  const PLAYBACK_EVENTS = ["loadstart", "loadedmetadata", "canplay", "play", "playing"];
  const ancestorOrigins = Array.from(window.location.ancestorOrigins ?? []);
  const isDescendantOfMultisportHost = ancestorOrigins.some((origin) =>
    HOST_HOSTNAMES.has(new URL(origin).hostname),
  );
  let currentVideo = null;
  let disposeVideo = () => {};
  let requestedMutedState = true;

  if (!isDescendantOfMultisportHost) {
    return;
  }

  window.addEventListener("message", (event) => {
    if (event.data?.source !== APP_MESSAGE_SOURCE) {
      return;
    }

    if (event.data?.type === SET_MUTED) {
      requestedMutedState = event.data.muted !== false;
      syncVideoElement();
      applyRequestedMutedState();
      return;
    }

    if (event.data?.type !== TOGGLE_MUTE) {
      return;
    }

    syncVideoElement();
    if (!(currentVideo instanceof HTMLVideoElement)) {
      return;
    }

    requestedMutedState = !currentVideo.muted;
    applyRequestedMutedState();
  });

  // Providers may replace the video after initial playback or during recovery.
  new MutationObserver(syncVideoElement).observe(document, { childList: true, subtree: true });
  syncVideoElement();
  // Ask for the current state after our listener exists, even if load already fired.
  window.parent.postMessage({ source: APP_MESSAGE_SOURCE, type: "multisport420:audio-ready" }, "*");

  function syncVideoElement() {
    const element = document.querySelector("video");
    const video = element instanceof HTMLVideoElement ? element : null;
    if (video === currentVideo) return;
    if (currentVideo) {
      disposeVideo();
      currentVideo.muted = true;
    }
    currentVideo = video;
    if (video) disposeVideo = init(video);
  }

  function init(video) {
    let disposed = false;
    let cycle;
    let pending = null;
    let retryTimer = null;
    // The first loadstart can belong to the initial play() call. Likewise,
    // emptied + loadstart describe one reload, not two independent attempts.
    let awaitingLoadStart = true;

    function stopCycle() {
      if (cycle) cycle.active = false;
      clearTimeout(retryTimer);
      retryTimer = null;
      for (const type of READY_EVENTS) video.removeEventListener(type, scheduleRetry);
      video.removeEventListener("error", onMediaError);
    }

    function scheduleRetry() {
      if (disposed || !cycle.active || pending || retryTimer !== null) return;
      if (cycle.attempts >= MAX_PLAY_ATTEMPTS) {
        stopCycle();
        return;
      }
      // A timer also covers canplay arriving before an aborted play settles.
      const delay = Math.min(250 * 2 ** Math.max(0, cycle.attempts - 1), 2000);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        attemptPlay();
      }, delay);
    }

    function settle(attempt, error) {
      if (disposed || pending !== attempt) return;
      pending = null;
      if (attempt.cycle !== cycle) {
        // load() invalidates the old result, but wait for it to settle before
        // issuing another play request on this same element.
        scheduleRetry();
        return;
      }
      if (!cycle.active) return;
      if (!error) {
        stopCycle();
        return;
      }
      console.log("multisport:pooembed:play-error", error);
      if (error.name === "AbortError") scheduleRetry();
      else stopCycle(); // Includes policy rejection and unsupported media.
    }

    function attemptPlay() {
      if (disposed || !cycle.active || pending) return;
      const attempt = { cycle };
      pending = attempt;
      cycle.attempts += 1;
      applyRequestedMutedState();
      try {
        const result = video.play();
        if (result && typeof result.then === "function") {
          void result.then(() => settle(attempt), error => settle(attempt, error));
        } else {
          // Older players may not return a promise; wait for playing or retry
          // if playback has not actually started.
          pending = null;
          if (video.paused === false) stopCycle();
          else scheduleRetry();
        }
      } catch (error) {
        settle(attempt, error);
      }
    }

    function startCycle() {
      stopCycle();
      cycle = { active: true, attempts: 0 };
      for (const type of READY_EVENTS) video.addEventListener(type, scheduleRetry);
      video.addEventListener("error", onMediaError);
      attemptPlay();
    }

    function onMediaError() {
      // Decode/format failures cannot be repaired by repeating play().
      if (video.error?.code === 3 || video.error?.code === 4) stopCycle();
    }

    function onEmptied() {
      awaitingLoadStart = true;
      startCycle();
    }

    function onPlayback(event) {
      // Preserve app audio at playback boundaries, including after success.
      applyRequestedMutedState();
      if (event.type === "playing") stopCycle();
      if (event.type === "loadstart") {
        if (!awaitingLoadStart || !cycle.active) startCycle();
        awaitingLoadStart = false;
      }
    }

    for (const type of PLAYBACK_EVENTS) video.addEventListener(type, onPlayback);
    video.addEventListener("emptied", onEmptied);
    video.autoplay = true;
    video.playsInline = true;
    startCycle();
    return () => {
      disposed = true;
      stopCycle();
      for (const type of PLAYBACK_EVENTS) video.removeEventListener(type, onPlayback);
      video.removeEventListener("emptied", onEmptied);
    };
  }

  function applyRequestedMutedState() {
    if (!(currentVideo instanceof HTMLVideoElement)) {
      return;
    }

    currentVideo.muted = requestedMutedState;
  }
})();
