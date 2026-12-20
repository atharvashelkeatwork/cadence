"use strict";

/* remote-media-bridge - Firefox for Android background relay
 *
 * Maintains an SSE subscription to https://ntfy.sh/<topic>/sse, forwards
 * COMMAND messages from the Work PC remote UI to the target tab, and relays
 * STATE snapshots from the content script back to https://ntfy.sh/<topic>.
 *
 * Every message carries "from": "remote" | "phone"; this side ignores its own
 * STATE echoes. Zero backend, zero build step.
 */

const api = typeof browser !== "undefined" ? browser : chrome;

const NTFY_BASE = "https://ntfy.sh";
const STORAGE_KEY = "rmb.topic";
const TOPIC_RE = /^[A-Za-z0-9_-]{1,64}$/;
const RANOBE_TAB_RE = /^https:\/\/(?:[^/]+\.)?ranobes\.top\//i;

/* The content script may emit STATE every second, but ntfy.sh rate limits
 * and the remote UI only needs a live-enough bar. Throttle posts, while
 * letting play/pause transitions through immediately. */
const MIN_STATE_INTERVAL = 2000;

let topic = "";
let source = null;
let retry = 0;
let retryTimer = null;
let connectSeq = 0;

let online = false;
let lastState = null;

let lastPostAt = 0;
let lastPosted = "";
let lastPostedPlaying = null;
let pendingState = null;
let postTimer = null;

/* ------------------------------------------------------------------ */
/* Topic helpers                                                       */
/* ------------------------------------------------------------------ */

function normalizeTopic(value) {
  return (value || "").trim();
}

function topicIsValid(value) {
  return TOPIC_RE.test(value);
}

async function loadTopic() {
  const stored = await api.storage.local.get(STORAGE_KEY);
  return normalizeTopic(stored[STORAGE_KEY]);
}

/* ------------------------------------------------------------------ */
/* ntfy transport: SSE in, HTTPS POST out, exponential backoff          */
/* ------------------------------------------------------------------ */

function setOnline(value) {
  online = Boolean(value);
  if (!api.browserAction) return;
  try {
    api.browserAction.setBadgeText({ text: online ? "" : "!" });
    if (!online) api.browserAction.setBadgeBackgroundColor({ color: "#FF453A" });
  } catch {
    /* the badge is cosmetic */
  }
}

function teardown() {
  clearTimeout(retryTimer);
  retryTimer = null;
  if (source) {
    try {
      source.close();
    } catch {
      /* already closed */
    }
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
  if (!topicIsValid(topic)) {
    setOnline(false);
    return;
  }

  const seq = ++connectSeq;
  const next = new EventSource(`${NTFY_BASE}/${encodeURIComponent(topic)}/sse`);
  source = next;

  next.onopen = () => {
    if (seq !== connectSeq) return;
    retry = 0;
    setOnline(true);
    // Ask the current tab for a fresh snapshot as soon as we are subscribed.
    routeCommand({ action: "STATUS", ts: Date.now() });
  };

  next.onmessage = (event) => {
    if (seq !== connectSeq) return;
    handleEnvelope(event.data);
  };

  next.onerror = () => {
    if (seq !== connectSeq) return;
    setOnline(false);
    try {
      next.close();
    } catch {
      /* already closed */
    }
    if (source === next) source = null;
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
  // ntfy wraps the JSON we POSTed in envelope.message; keepalive/open
  // events have no message and are ignored.
  if (!envelope || typeof envelope.message !== "string") return;

  let msg;
  try {
    msg = JSON.parse(envelope.message);
  } catch {
    return;
  }

  // Self-echo prevention: this side only listens to the remote.
  if (!msg || msg.from !== "remote" || msg.type !== "COMMAND") return;

  routeCommand(msg);
}

/* ------------------------------------------------------------------ */
/* Command routing: active ranobes.top tab, else any ranobes.top tab,   */
/* else the active media-capable tab.                                    */
/* ------------------------------------------------------------------ */

function isRanobeTab(tab) {
  return Boolean(tab && typeof tab.url === "string" && RANOBE_TAB_RE.test(tab.url));
}

async function findTargetTab() {
  let tabs;
  try {
    tabs = await api.tabs.query({});
  } catch {
    return null;
  }

  const active = tabs.find((tab) => tab.active);
  if (isRanobeTab(active)) return active;

  const matching = tabs.filter(isRanobeTab);
  if (matching.length) {
    matching.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    return matching[0];
  }

  if (active && /^https?:/i.test(active.url || "")) return active;
  return null;
}

async function routeCommand(cmd) {
  if (!cmd || typeof cmd.action !== "string") return;

  const tab = await findTargetTab();
  if (!tab || tab.id == null) return;

  try {
    const response = await api.tabs.sendMessage(tab.id, {
      type: "COMMAND",
      action: cmd.action,
      ts: Number(cmd.ts) || Date.now(),
    });
    // The content script answers STATUS with a STATE snapshot.
    if (response && response.type === "STATE") queueState(response.state);
  } catch {
    // No content script in that tab (yet) - nothing else to do.
  }
}

/* ------------------------------------------------------------------ */
/* STATE relay: normalize, throttle, POST back to ntfy                  */
/* ------------------------------------------------------------------ */

function clamp(value, min, max, fallback = min) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function normalizeState(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    playing: Boolean(raw.playing),
    title: typeof raw.title === "string" ? raw.title.slice(0, 300) : "",
    url: typeof raw.url === "string" ? raw.url.slice(0, 1000) : "",
    progress: clamp(Number(raw.progress), 0, 100, 0),
    progressLabel:
      typeof raw.progressLabel === "string" && raw.progressLabel.trim()
        ? raw.progressLabel.trim().slice(0, 40)
        : "0:00",
  };
}

function stateSignature(state) {
  return JSON.stringify([
    state.playing,
    state.title,
    state.progressLabel,
    Math.round(state.progress),
  ]);
}

async function postState(state) {
  if (!topicIsValid(topic)) return false;
  try {
    const res = await fetch(`${NTFY_BASE}/${encodeURIComponent(topic)}`, {
      method: "POST",
      body: JSON.stringify({
        from: "phone",
        type: "STATE",
        ...state,
        ts: Date.now(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function flushState() {
  clearTimeout(postTimer);
  postTimer = null;

  const state = pendingState;
  pendingState = null;
  if (!state) return;

  const signature = stateSignature(state);
  if (signature === lastPosted) return;

  lastPostAt = Date.now();
  const ok = await postState(state);
  if (ok) {
    lastPosted = signature;
    lastPostedPlaying = state.playing;
  }
}

function queueState(raw) {
  const state = normalizeState(raw);
  if (!state) return;

  lastState = state;
  if (stateSignature(state) === lastPosted) return;

  pendingState = state;
  const urgent = state.playing !== lastPostedPlaying;
  const wait = Math.max(0, MIN_STATE_INTERVAL - (Date.now() - lastPostAt));
  if (urgent || wait === 0) flushState();
  else if (!postTimer) postTimer = setTimeout(flushState, wait);
}

/* ------------------------------------------------------------------ */
/* Popup + content-script messaging                                    */
/* ------------------------------------------------------------------ */

api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return;

  if (message.type === "STATE") {
    queueState(message.state);
    return;
  }

  if (message.type === "GET_STATUS") {
    sendResponse({ online, topic, lastState });
  }
});

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes[STORAGE_KEY]) return;
  const next = normalizeTopic(changes[STORAGE_KEY].newValue);
  if (next === topic) return;

  topic = next;
  retry = 0;
  lastState = null;
  lastPosted = "";
  lastPostedPlaying = null;
  pendingState = null;
  clearTimeout(postTimer);
  postTimer = null;
  setOnline(false);
  connect();
});

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    if (!topicIsValid(topic)) return;
    retry = 0;
    connect();
  });
}

async function init() {
  try {
    topic = await loadTopic();
  } catch {
    topic = "";
  }
  connect();
}

init();
