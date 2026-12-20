"use strict";

/* remote-media-bridge - Firefox for Android popup
 *
 * Configures the shared secret topic in browser.storage.local, shows the
 * relay connection status and copies the GitHub Pages remote URL with
 * #topic= pre-filled.
 */

const api = typeof browser !== "undefined" ? browser : chrome;

const STORAGE_KEY = "rmb.topic";
const TOPIC_RE = /^[A-Za-z0-9_-]{1,64}$/;
const REMOTE_URL = "https://atharvashelkeatwork.github.io/remote-media-bridge/";
/* 32 unambiguous characters, so byte % length is unbiased. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789_";
const TOPIC_BYTES = 32;
const SAVE_DELAY = 300;

const els = {
  conn: document.getElementById("conn"),
  connLabel: document.getElementById("connLabel"),
  topic: document.getElementById("topic"),
  topicHint: document.getElementById("topicHint"),
  generateBtn: document.getElementById("generateBtn"),
  mediaTitle: document.getElementById("mediaTitle"),
  mediaMeta: document.getElementById("mediaMeta"),
  copyBtn: document.getElementById("copyBtn"),
  toast: document.getElementById("toast"),
};

let topic = "";
let savedTopic = "";
let saveTimer = null;
let toastTimer = null;

/* ------------------------------------------------------------------ */
/* Topic helpers                                                       */
/* ------------------------------------------------------------------ */

function normalizeTopic(value) {
  return (value || "").trim();
}

function topicIsValid(value) {
  return TOPIC_RE.test(value);
}

function randomTopic() {
  const bytes = new Uint8Array(TOPIC_BYTES);
  crypto.getRandomValues(bytes);
  let out = "rmb-";
  for (const byte of bytes) out += ALPHABET[byte % ALPHABET.length];
  return out;
}

function remoteUrl() {
  return `${REMOTE_URL}#topic=${encodeURIComponent(topic)}`;
}

function setHint() {
  if (!topicIsValid(topic)) {
    els.topicHint.textContent = "Invalid topic: 1-64 letters, digits, dashes or underscores.";
    return;
  }
  els.topicHint.textContent = "Share this topic with the Work PC remote UI.";
}

async function saveTopic(value) {
  topic = normalizeTopic(value);
  els.topic.value = topic;
  setHint();
  els.copyBtn.title = topicIsValid(topic) ? remoteUrl() : "Set a valid topic first";

  if (!topicIsValid(topic) || topic === savedTopic) return;
  savedTopic = topic;
  try {
    await api.storage.local.set({ [STORAGE_KEY]: topic });
  } catch {
    savedTopic = "";
    showToast("Could not save topic");
  }
}

function queueSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveTopic(els.topic.value), SAVE_DELAY);
}

async function loadTopic() {
  const stored = await api.storage.local.get(STORAGE_KEY);
  let value = normalizeTopic(stored[STORAGE_KEY]);

  if (!topicIsValid(value)) {
    value = randomTopic();
    await api.storage.local.set({ [STORAGE_KEY]: value });
  }

  topic = value;
  savedTopic = value;
  els.topic.value = value;
  setHint();
  els.copyBtn.title = remoteUrl();
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

function showToast(text) {
  els.toast.textContent = text;
  els.toast.dataset.show = "true";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.dataset.show = "false";
  }, 1600);
}

function setOnline(online) {
  els.conn.dataset.online = String(online);
  els.connLabel.textContent = online ? "ONLINE" : "OFFLINE";
}

function renderStatus(status) {
  if (!status || typeof status !== "object") return;
  setOnline(Boolean(status.online));

  const state = status.lastState;
  if (!state) {
    els.mediaTitle.textContent = "No media reported yet";
    els.mediaMeta.textContent = "\u2013";
    return;
  }

  els.mediaTitle.textContent =
    typeof state.title === "string" && state.title.trim() ? state.title.trim() : "Untitled media";
  const pct = Math.round(Number(state.progress) || 0);
  const label = typeof state.progressLabel === "string" && state.progressLabel ? state.progressLabel : "0:00";
  els.mediaMeta.textContent = `${state.playing ? "playing" : "paused"} \u00b7 ${label} \u00b7 ${pct}%`;
}

async function refreshStatus() {
  try {
    renderStatus(await api.runtime.sendMessage({ type: "GET_STATUS" }));
  } catch {
    setOnline(false);
  }
}

function copyFallback(text) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  return ok;
}

async function onCopy() {
  if (!topicIsValid(topic)) {
    els.topic.focus();
    showToast("Set a valid topic first");
    return;
  }

  const url = remoteUrl();
  try {
    await navigator.clipboard.writeText(url);
    showToast("Remote link copied");
  } catch {
    showToast(copyFallback(url) ? "Remote link copied" : "Copy failed");
  }
}

function onGenerate() {
  const value = randomTopic();
  els.topic.value = value;
  saveTopic(value);
  showToast("New secret topic generated");
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

function init() {
  els.topic.addEventListener("input", queueSave);
  els.topic.addEventListener("blur", () => {
    clearTimeout(saveTimer);
    saveTopic(els.topic.value);
  });
  els.topic.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    clearTimeout(saveTimer);
    saveTopic(els.topic.value);
    els.topic.blur();
  });
  els.generateBtn.addEventListener("click", onGenerate);
  els.copyBtn.addEventListener("click", onCopy);

  loadTopic().then(() => {
    refreshStatus();
    setInterval(refreshStatus, 1000);
  });
}

init();
