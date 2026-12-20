"use strict";

/* remote-media-bridge - Work PC remote UI
 *
 * Sends COMMAND messages to the Firefox for Android extension and listens
 * for STATE messages, relayed over https://ntfy.sh/<topic> (HTTPS POST + SSE).
 * Zero backend, zero build step.
 *
 * Every message carries "from": "remote" | "phone". Both sides ignore their
 * own messages, which prevents the remote UI from reacting to itself.
 */

const NTFY_BASE = "https://ntfy.sh";
const TOPIC_RE = /^[A-Za-z0-9_-]{1,64}$/;
const STORAGE = { topic: "rmb.topic", theme: "rmb.theme" };
const THEME_CYCLE = ["AUTO", "DARK", "LIGHT"];

const els = {
  conn: document.getElementById("conn"),
  connLabel: document.getElementById("connLabel"),
  themePill: document.getElementById("themePill"),
  playBtn: document.getElementById("playBtn"),
  playIcon: document.getElementById("playIcon"),
  pauseIcon: document.getElementById("pauseIcon"),
  title: document.getElementById("title"),
  progressBar: document.getElementById("progressBar"),
  progressFill: document.getElementById("progressFill"),
  progressLabel: document.getElementById("progressLabel"),
  progressPct: document.getElementById("progressPct"),
  topic: document.getElementById("topic"),
  copyBtn: document.getElementById("copyBtn"),
  configHint: document.getElementById("configHint"),
  toast: document.getElementById("toast"),
};

const state = {
  topic: "",
  online: false,
  playing: false,
  progress: 0,
  progressLabel: "0:00",
  title: "Nothing playing",
  lastStateTs: 0,
};

let source = null;
let retry = 0;
let retryTimer = null;
let topicTimer = null;
let toastTimer = null;
let themeMode = "AUTO";

/* ------------------------------------------------------------------ */
/* Theme: Follow System by default, 1-tap AUTO / DARK / LIGHT cycle     */
/* ------------------------------------------------------------------ */

const media = window.matchMedia("(prefers-color-scheme: dark)");

function loadTheme() {
  const saved = localStorage.getItem(STORAGE.theme);
  return THEME_CYCLE.includes(saved) ? saved : "AUTO";
}

function resolvedTheme() {
  if (themeMode === "DARK") return "dark";
  if (themeMode === "LIGHT") return "light";
  return media.matches ? "dark" : "light";
}

function applyTheme() {
  document.documentElement.dataset.theme = resolvedTheme();
  els.themePill.textContent = themeMode;
  els.themePill.setAttribute("aria-label", `Theme: ${themeMode}. Tap to change.`);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const canvas = getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim();
    if (canvas) meta.setAttribute("content", canvas);
  }
}

function cycleTheme() {
  themeMode = THEME_CYCLE[(THEME_CYCLE.indexOf(themeMode) + 1) % THEME_CYCLE.length];
  localStorage.setItem(STORAGE.theme, themeMode);
  applyTheme();
}

/* ------------------------------------------------------------------ */
/* Topic: localStorage + #topic= URL hash support                      */
/* ------------------------------------------------------------------ */

function normalizeTopic(value) {
  return (value || "").trim();
}

function topicIsValid(topic) {
  return TOPIC_RE.test(topic);
}

function readHashTopic() {
  const raw = location.hash.replace(/^#/, "");
  if (!raw) return "";
  return normalizeTopic(new URLSearchParams(raw).get("topic"));
}

function syncHash(topic) {
  const next = topic ? `#topic=${encodeURIComponent(topic)}` : location.pathname + location.search;
  if (location.hash === next || (topic === "" && location.hash === "")) return;
  try {
    history.replaceState(null, "", next);
  } catch {
    /* file:// or sandboxed contexts may refuse; the hash is a convenience only */
  }
}

function updateTopicHint() {
  if (!state.topic) {
    els.configHint.textContent =
      "Set a topic to connect. It stays in this browser and is shared with the Firefox for Android extension.";
    return;
  }
  if (!topicIsValid(state.topic)) {
    els.configHint.textContent = "Invalid topic: use 1-64 letters, digits, dashes or underscores.";
    return;
  }
  els.configHint.textContent = `Listening on "${state.topic}" via ntfy.sh. The Firefox for Android extension must use the same topic.`;
}

function applyTopic(next, { syncInput = true, persist = true, reconnect = true } = {}) {
  next = normalizeTopic(next);
  const changed = next !== state.topic;
  if (syncInput && els.topic.value !== next) els.topic.value = next;
  if (persist) {
    if (next) localStorage.setItem(STORAGE.topic, next);
    else localStorage.removeItem(STORAGE.topic);
  }
  if (changed) {
    state.lastStateTs = 0;
    if (reconnect) {
      setOnline(false);
      state.playing = false;
      state.progress = 0;
      state.progressLabel = "0:00";
      state.title = "Nothing playing";
      render();
    }
  }
  state.topic = next;
  if (persist) syncHash(next);
  updateTopicHint();
  if (reconnect && (changed || !source)) connect();
}

/* ------------------------------------------------------------------ */
/* ntfy transport: POST commands, SSE for state with auto-reconnect    */
/* ------------------------------------------------------------------ */

function topicUrl(suffix = "") {
  return `${NTFY_BASE}/${encodeURIComponent(state.topic)}${suffix}`;
}

function setOnline(online) {
  state.online = online;
  els.conn.dataset.online = String(online);
  els.connLabel.textContent = online ? "ONLINE" : "OFFLINE";
}

function teardown() {
  clearTimeout(retryTimer);
  retryTimer = null;
  if (source) {
    source.close();
    source = null;
  }
}

function scheduleReconnect() {
  clearTimeout(retryTimer);
  const delay = Math.min(30000, 1000 * 2 ** retry);
  retry = Math.min(retry + 1, 5);
  retryTimer = setTimeout(connect, delay);
}

function connect() {
  teardown();
  if (!topicIsValid(state.topic)) {
    setOnline(false);
    return;
  }

  const next = new EventSource(topicUrl("/sse"));
  source = next;

  next.onopen = () => {
    if (source !== next) return;
    retry = 0;
    setOnline(true);
    // Ask the phone for its current state as soon as we are subscribed.
    sendCommand("STATUS", { silent: true });
  };

  next.onmessage = (event) => {
    if (source === next) handleEnvelope(event.data);
  };

  next.onerror = () => {
    if (source !== next) return;
    setOnline(false);
    next.close();
    source = null;
    scheduleReconnect();
  };
}

function handleEnvelope(raw) {
  let envelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    return;
  }
  if (!envelope || typeof envelope.message !== "string") return;

  let msg;
  try {
    msg = JSON.parse(envelope.message);
  } catch {
    return;
  }

  // Self-echo prevention: only trust messages from the phone.
  if (!msg || msg.from !== "phone" || msg.type !== "STATE") return;

  const ts = Number(msg.ts) || 0;
  if (ts && ts < state.lastStateTs) return; // stale replay after reconnect
  if (ts) state.lastStateTs = ts;

  state.playing = Boolean(msg.playing);
  state.progress = clamp(Number(msg.progress), 0, 100, 0);
  state.progressLabel =
    typeof msg.progressLabel === "string" && msg.progressLabel.trim()
      ? msg.progressLabel.trim()
      : "0:00";
  state.title =
    typeof msg.title === "string" && msg.title.trim() ? msg.title.trim() : "Nothing playing";
  els.title.title = typeof msg.url === "string" ? msg.url : "";

  render();
}

async function sendCommand(action, { silent = false } = {}) {
  if (!topicIsValid(state.topic)) {
    if (!silent) {
      els.topic.focus();
      showToast("Set a valid topic first");
    }
    return false;
  }

  const body = JSON.stringify({ from: "remote", type: "COMMAND", action, ts: Date.now() });
  try {
    const res = await fetch(topicUrl(), { method: "POST", body });
    if (!res.ok) throw new Error(`ntfy responded ${res.status}`);
    return true;
  } catch {
    if (!silent) showToast("Could not reach ntfy.sh");
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

function clamp(value, min, max, fallback = min) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function render() {
  const playing = state.playing;

  els.playBtn.dataset.playing = String(playing);
  els.playBtn.setAttribute("aria-pressed", String(playing));
  els.playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
  els.playIcon.hidden = playing;
  els.pauseIcon.hidden = !playing;

  els.title.textContent = state.title;

  const pct = Math.round(clamp(state.progress, 0, 100, 0));
  els.progressFill.style.width = `${pct}%`;
  els.progressBar.setAttribute("aria-valuenow", String(pct));
  els.progressPct.textContent = `${pct}%`;
  els.progressLabel.textContent = state.progressLabel;

  document.documentElement.dataset.playing = String(playing);
}

function togglePlayback() {
  if (!topicIsValid(state.topic)) {
    els.topic.focus();
    showToast("Set a valid topic first");
    return;
  }

  // Optimistic flip: the phone reconciles with the next STATE message.
  state.playing = !state.playing;
  render();

  sendCommand(state.playing ? "PLAY" : "PAUSE").then((ok) => {
    if (ok) return;
    state.playing = !state.playing;
    render();
  });
}

function showToast(text) {
  els.toast.textContent = text;
  els.toast.dataset.show = "true";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.dataset.show = "false";
  }, 1800);
}

async function copyBookmarkUrl() {
  const topic = normalizeTopic(els.topic.value) || state.topic;
  if (!topic) {
    els.topic.focus();
    showToast("Set a topic first");
    return;
  }

  const url = `${location.origin}${location.pathname}#topic=${encodeURIComponent(topic)}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast("Bookmark URL copied");
  } catch {
    const area = document.createElement("textarea");
    area.value = url;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    showToast(ok ? "Bookmark URL copied" : "Copy failed");
  }
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

function onTopicInput() {
  clearTimeout(topicTimer);
  topicTimer = setTimeout(() => {
    applyTopic(els.topic.value, { syncInput: false });
  }, 450);
}

function onTopicKeydown(event) {
  if (event.key !== "Enter") return;
  event.preventDefault();
  clearTimeout(topicTimer);
  applyTopic(els.topic.value);
  els.topic.blur();
}

function onGlobalKeydown(event) {
  if (event.code !== "Space" && event.key !== " ") return;
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    target.closest("input, textarea, select, button, a, [contenteditable='true']")
  ) {
    return;
  }
  event.preventDefault();
  togglePlayback();
}

function onHashChange() {
  const topic = readHashTopic();
  if (topic && topic !== state.topic) applyTopic(topic);
}

function init() {
  themeMode = loadTheme();
  applyTheme();

  els.themePill.addEventListener("click", cycleTheme);
  els.playBtn.addEventListener("click", togglePlayback);
  els.copyBtn.addEventListener("click", copyBookmarkUrl);
  els.topic.addEventListener("input", onTopicInput);
  els.topic.addEventListener("keydown", onTopicKeydown);
  document.addEventListener("keydown", onGlobalKeydown);
  window.addEventListener("hashchange", onHashChange);
  window.addEventListener("online", connect);

  media.addEventListener("change", () => {
    if (themeMode === "AUTO") applyTheme();
  });

  // Reconnect immediately when the tab becomes visible after a long sleep.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !source && topicIsValid(state.topic)) {
      connect();
    }
  });

  const initial = readHashTopic() || normalizeTopic(localStorage.getItem(STORAGE.topic));
  applyTopic(initial, { persist: Boolean(initial) });
  render();
}

init();
