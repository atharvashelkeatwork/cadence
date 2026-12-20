"use strict";

/* remote-media-bridge - Firefox for Android content script
 *
 * Runs on ranobes.top (and any media page the manifest matches) and owns the
 * actual playback control:
 *
 *   1. the ranobes reader "#listen" player button + paragraph/chapter progress,
 *   2. window.speechSynthesis (pause/resume) when the reader speaks,
 *   3. generic <audio>/<video> elements (currentTime/duration).
 *
 * It answers TOGGLE / PLAY / PAUSE / STATUS commands from background.js and
 * emits periodic STATE snapshots while something is playing, so the Work PC
 * progress bar stays live. Zero backend, zero build step.
 */

(() => {
  if (globalThis.__rmbContentLoaded) return;
  globalThis.__rmbContentLoaded = true;

  const api = typeof browser !== "undefined" ? browser : chrome;

  const ACTIONS = new Set(["TOGGLE", "PLAY", "PAUSE", "STATUS"]);
  /* A STATE tick per second keeps the remote bar live; background.js throttles
   * the actual ntfy.sh posts to one every two seconds. */
  const TICK_MS = 1000;
  /* Give the page a moment to react to a click() before snapshotting. */
  const REACTION_MS = 120;
  const LABEL_MAX = 40;

  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;

  let lastSignature = "";

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function clamp(value, min, max, fallback = min) {
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, value));
  }

  function clock(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = h ? String(m).padStart(2, "0") : String(m);
    return `${h ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
  }

  function shortLabel(text) {
    const trimmed = String(text || "").trim();
    return (trimmed || "0:00").slice(0, LABEL_MAX);
  }

  /* ------------------------------------------------------------------ */
  /* Media elements: the generic <audio>/<video> fallback                 */
  /* ------------------------------------------------------------------ */

  function mediaElements() {
    return Array.from(document.querySelectorAll("audio, video"));
  }

  function hasDuration(el) {
    return Boolean(el) && Number.isFinite(el.duration) && el.duration > 0;
  }

  function pickMedia() {
    const list = mediaElements();
    if (!list.length) return null;
    return (
      list.find((el) => !el.paused && !el.ended && el.readyState > 0) ||
      list.find((el) => hasDuration(el) && el.readyState > 0) ||
      list[0]
    );
  }

  function playMedia(el) {
    if (!el) return false;
    try {
      const result = el.play();
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch {
      return false;
    }
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* ranobes reader: "#listen" button + paragraph/chapter progress        */
  /* ------------------------------------------------------------------ */

  const READER_ROOTS = ["#content", ".text", ".chapter-text", ".reader", "article", "main"];

  function listenControl() {
    const el = document.querySelector("#listen");
    if (!el) return null;
    return (
      el.closest("button, a, [role='button'], input") ||
      el.querySelector("button, a, [role='button']") ||
      el
    );
  }

  function readerRoot() {
    for (const selector of READER_ROOTS) {
      const el = document.querySelector(selector);
      if (el && el.querySelectorAll("p").length >= 3) return el;
    }
    return document.body;
  }

  function readerLooksActive() {
    const el = listenControl();
    if (!el) return false;
    if (el.getAttribute("aria-pressed") === "true") return true;
    const marker = [
      el.className,
      el.getAttribute("aria-label"),
      el.getAttribute("title"),
      el.textContent,
    ].join(" ");
    return /(active|playing|pause|stop)/i.test(marker);
  }

  function clickListen() {
    const el = listenControl();
    if (!el) return false;
    try {
      el.click();
    } catch {
      return false;
    }
    return true;
  }

  function activeParagraph(paragraphs) {
    if (!paragraphs.length) return -1;
    const active = readerRoot().querySelector(
      "p.active, p.current, p[class*='active'], p[class*='current']"
    );
    return active ? paragraphs.indexOf(active) : -1;
  }

  function readerProgress() {
    const paragraphs = Array.from(readerRoot().querySelectorAll("p"));
    const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const scrolled = clamp((window.scrollY / scrollable) * 100, 0, 100);

    if (!paragraphs.length) return { progress: scrolled, label: `${Math.round(scrolled)}%` };

    const active = activeParagraph(paragraphs);
    if (active >= 0) {
      return {
        progress: ((active + 1) / paragraphs.length) * 100,
        label: `p ${active + 1}/${paragraphs.length}`,
      };
    }

    // No highlight to follow (paused, or a player without one): estimate the
    // current paragraph from where the reader has scrolled to.
    const probe = window.scrollY + window.innerHeight * 0.35;
    let index = 0;
    for (const paragraph of paragraphs) {
      const top = paragraph.getBoundingClientRect().top + window.scrollY;
      if (top > probe) break;
      index += 1;
    }
    return { progress: scrolled, label: `p ${Math.max(1, index)}/${paragraphs.length}` };
  }

  /* ------------------------------------------------------------------ */
  /* Commands                                                            */
  /* ------------------------------------------------------------------ */

  function applyAction(action) {
    if (action === "STATUS") return;

    const media = pickMedia();

    if (action === "PAUSE") {
      let acted = false;
      if (synth && (synth.speaking || synth.pending)) {
        synth.pause();
        acted = true;
      }
      if (media && !media.paused) {
        media.pause();
        acted = true;
      }
      // Reader driven by something other than speechSynthesis/media.
      if (!acted && readerLooksActive()) clickListen();
      return;
    }

    if (action === "PLAY") {
      if (synth && synth.paused) {
        synth.resume();
        return;
      }
      if (media) {
        playMedia(media);
        return;
      }
      if (!readerLooksActive()) clickListen();
      return;
    }

    // TOGGLE: whatever is actually playing wins.
    if (media && !media.paused && !media.ended) {
      media.pause();
      return;
    }
    if (synth && synth.speaking) {
      if (synth.paused) synth.resume();
      else synth.pause();
      return;
    }
    if (clickListen()) return;
    if (media) {
      playMedia(media);
      return;
    }
    if (synth) {
      if (synth.paused) synth.resume();
      else synth.pause();
    }
  }

  /* ------------------------------------------------------------------ */
  /* STATE snapshots                                                     */
  /* ------------------------------------------------------------------ */

  function pageTitle() {
    const heading = document.querySelector("h1");
    const text = heading && heading.textContent.trim();
    return (text || document.title || "Media").trim().slice(0, 300);
  }

  function snapshot() {
    const media = pickMedia();
    const speechActive = Boolean(synth && (synth.speaking || synth.pending));

    let playing;
    if (speechActive) playing = !synth.paused;
    else if (media) playing = !media.paused && !media.ended;
    else playing = readerLooksActive();

    let progress = 0;
    let progressLabel = "0:00";

    // Prefer real media timing, unless the reader player is the thing that is
    // playing (a paused ad <audio> should not hijack the reader progress).
    if (hasDuration(media) && (!media.paused || !listenControl())) {
      progress = (media.currentTime / media.duration) * 100;
      progressLabel = `${clock(media.currentTime)} / ${clock(media.duration)}`;
    } else {
      const reader = readerProgress();
      progress = reader.progress;
      progressLabel = reader.label;
    }

    return {
      playing,
      title: pageTitle(),
      url: location.href,
      progress: clamp(progress, 0, 100, 0),
      progressLabel: shortLabel(progressLabel),
    };
  }

  function signature(state) {
    return JSON.stringify([
      state.playing,
      state.title,
      state.progressLabel,
      Math.round(state.progress),
    ]);
  }

  function emit(force = false) {
    const state = snapshot();
    const sig = signature(state);

    // While playing, refresh once per tick so the remote bar moves; while
    // idle, only report real changes. background.js does the real throttling.
    if (!force && sig === lastSignature && !state.playing) return state;

    lastSignature = sig;
    try {
      api.runtime.sendMessage({ type: "STATE", state });
    } catch {
      /* background page may be restarting; the next tick retries */
    }
    return state;
  }

  /* ------------------------------------------------------------------ */
  /* Wiring: commands in, periodic STATE out                             */
  /* ------------------------------------------------------------------ */

  api.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== "COMMAND") return undefined;

    const action = String(message.action || "").toUpperCase();
    if (!ACTIONS.has(action)) return undefined;

    applyAction(action);

    if (action === "STATUS") {
      sendResponse({ type: "STATE", state: emit(true) });
      return undefined;
    }

    setTimeout(() => {
      sendResponse({ type: "STATE", state: emit(true) });
    }, REACTION_MS);
    return true; // keep the response channel open
  });

  // Native media events are reliable even when the remote changes playback.
  for (const type of ["play", "pause", "ended", "loadedmetadata", "ratechange"]) {
    document.addEventListener(type, () => emit(true), true);
  }

  setInterval(() => emit(false), TICK_MS);
})();
