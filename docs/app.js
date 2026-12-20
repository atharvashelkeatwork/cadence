(() => {
  "use strict";

  const NTFY_BASE = "https://ntfy.sh";
  const TOPIC_KEY = "cadence-topic";
  const THEME_KEY = "cadence-theme";
  const ONLINE_WINDOW_MS = 120000;
  const THEME_CYCLE = ["AUTO", "DARK", "LIGHT"];

  const PLAY_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 5v14l11-7z"/></svg>';
  const PAUSE_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';

  const el = {
    connPill: document.getElementById("connPill"),
    connText: document.getElementById("connText"),
    themeBtn: document.getElementById("themeBtn"),
    stateLabel: document.getElementById("stateLabel"),
    lastSeen: document.getElementById("lastSeen"),
    toggleBtn: document.getElementById("toggleBtn"),
    toggleIcon: document.getElementById("toggleIcon"),
    toggleText: document.getElementById("toggleText"),
    mediaTitle: document.getElementById("mediaTitle"),
    progressBar: document.getElementById("progressBar"),
    progressFill: document.getElementById("progressFill"),
    progressLabel: document.getElementById("progressLabel"),
    progressPct: document.getElementById("progressPct"),
    syncBtn: document.getElementById("syncBtn"),
    feedback: document.getElementById("feedback"),
    topicInput: document.getElementById("topicInput"),
    revealBtn: document.getElementById("revealBtn"),
    saveBtn: document.getElementById("saveBtn"),
    copyBtn: document.getElementById("copyBtn")
  };

  const state = {
    topic: "",
    es: null,
    sseOpen: false,
    playing: null,
    title: "",
    url: "",
    progress: 0,
    progressLabel: "—",
    lastPhoneTs: 0,
    feedbackTimer: null
  };

  function showFeedback(text) {
    el.feedback.textContent = text;
    if (state.feedbackTimer) clearTimeout(state.feedbackTimer);
    state.feedbackTimer = setTimeout(() => {
      el.feedback.textContent = "";
    }, 2600);
  }

  function sanitizeTopic(raw) {
    return String(raw || "")
      .trim()
      .replace(/^https?:\/\/ntfy\.sh\//i, "")
      .replace(/\/sse\/?$/i, "")
      .replace(/^\/+|\/+$/g, "")
      .replace(/[^A-Za-z0-9_-]/g, "");
  }

  function readTopicFromHash() {
    const hash = window.location.hash || "";
    const match = hash.match(/topic=([^&]+)/);
    return match ? sanitizeTopic(decodeURIComponent(match[1])) : "";
  }

  function formatAgo(ts) {
    if (!ts) return "no signal";
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 5) return "just now";
    if (diff < 60) return diff + "s ago";
    const mins = Math.floor(diff / 60);
    if (mins < 60) return mins + "m ago";
    const hrs = Math.floor(mins / 60);
    return hrs + "h ago";
  }

  function applyTheme(mode) {
    const safeMode = THEME_CYCLE.includes(mode) ? mode : "AUTO";
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const resolved = safeMode === "AUTO" ? (prefersDark ? "dark" : "light") : safeMode.toLowerCase();
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.themeMode = safeMode;
    el.themeBtn.textContent = safeMode;
    try {
      localStorage.setItem(THEME_KEY, safeMode);
    } catch (_) {}
  }

  function render() {
    const hasTopic = Boolean(state.topic);
    const recentPhone = state.lastPhoneTs > 0 && Date.now() - state.lastPhoneTs < ONLINE_WINDOW_MS;

    if (!hasTopic || !state.sseOpen) {
      el.connPill.dataset.state = "offline";
      el.connText.textContent = hasTopic ? "RECONNECTING" : "OFFLINE";
    } else if (recentPhone) {
      el.connPill.dataset.state = "online";
      el.connText.textContent = "ONLINE";
    } else {
      el.connPill.dataset.state = "waiting";
      el.connText.textContent = "WAITING";
    }

    el.toggleBtn.disabled = !hasTopic;
    el.syncBtn.disabled = !hasTopic;

    if (state.playing === true) {
      el.stateLabel.dataset.state = "playing";
      el.stateLabel.textContent = "[>] PLAYING";
      el.toggleIcon.innerHTML = PAUSE_SVG;
      el.toggleText.textContent = "PAUSE";
    } else if (state.playing === false) {
      el.stateLabel.dataset.state = "paused";
      el.stateLabel.textContent = "[||] PAUSED";
      el.toggleIcon.innerHTML = PLAY_SVG;
      el.toggleText.textContent = "PLAY";
    } else {
      el.stateLabel.dataset.state = "idle";
      el.stateLabel.textContent = hasTopic ? "[--] SYNCING" : "[--] NO TOPIC";
      el.toggleIcon.innerHTML = PLAY_SVG;
      el.toggleText.textContent = "PLAY / PAUSE";
    }

    el.lastSeen.textContent = formatAgo(state.lastPhoneTs);

    const displayTitle = state.title || (hasTopic ? "waiting for active firefox media tab" : "paste your secret topic below");
    el.mediaTitle.textContent = displayTitle;
    if (typeof state.url === "string" && /^https?:\/\//i.test(state.url)) {
      el.mediaTitle.href = state.url;
    } else {
      el.mediaTitle.removeAttribute("href");
    }

    const pct = Math.max(0, Math.min(100, Math.round(state.progress)));
    el.progressFill.style.width = pct + "%";
    el.progressBar.setAttribute("aria-valuenow", String(pct));
    el.progressPct.textContent = pct + "%";
    el.progressLabel.textContent = state.progressLabel || "—";
  }

  async function sendCommand(action) {
    if (!state.topic) {
      showFeedback("set a topic first");
      return;
    }
    const payload = {
      from: "remote",
      type: "COMMAND",
      action,
      ts: Date.now()
    };
    try {
      const res = await fetch(NTFY_BASE + "/" + encodeURIComponent(state.topic), {
        method: "POST",
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      showFeedback("sent " + action.toLowerCase());
    } catch (err) {
      showFeedback("send failed: " + (err && err.message ? err.message : "network error"));
    }
  }

  function handleToggle() {
    if (!state.topic) return;
    if (state.playing !== null) {
      state.playing = !state.playing;
      render();
    }
    sendCommand("TOGGLE");
  }

  function disconnect() {
    if (state.es) {
      state.es.close();
      state.es = null;
    }
    state.sseOpen = false;
  }

  function connect(topic) {
    disconnect();
    state.topic = sanitizeTopic(topic);
    el.topicInput.value = state.topic;
    if (!state.topic) {
      render();
      return;
    }
    try {
      localStorage.setItem(TOPIC_KEY, state.topic);
    } catch (_) {}

    const url = NTFY_BASE + "/" + encodeURIComponent(state.topic) + "/sse";
    const es = new EventSource(url);
    state.es = es;

    es.onopen = () => {
      state.sseOpen = true;
      render();
      sendCommand("STATUS");
    };

    es.onmessage = (ev) => {
      let envelope;
      try {
        envelope = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!envelope || envelope.event !== "message" || typeof envelope.message !== "string") return;

      let msg;
      try {
        msg = JSON.parse(envelope.message);
      } catch {
        return;
      }
      if (!msg || msg.from === "remote") return;
      if (msg.type !== "STATE") return;

      state.lastPhoneTs = Date.now();
      if (typeof msg.playing === "boolean") state.playing = msg.playing;
      if (typeof msg.title === "string") state.title = msg.title;
      if (typeof msg.url === "string") state.url = msg.url;
      if (typeof msg.progress === "number" && Number.isFinite(msg.progress)) {
        state.progress = Math.max(0, Math.min(100, msg.progress));
      }
      if (typeof msg.progressLabel === "string") state.progressLabel = msg.progressLabel;
      render();
    };

    es.onerror = () => {
      state.sseOpen = false;
      render();
    };

    render();
  }

  function isEditable(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
  }

  el.themeBtn.addEventListener("click", () => {
    const cur = document.documentElement.dataset.themeMode || "AUTO";
    const next = THEME_CYCLE[(THEME_CYCLE.indexOf(cur) + 1) % THEME_CYCLE.length];
    applyTheme(next);
  });

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if ((document.documentElement.dataset.themeMode || "AUTO") === "AUTO") {
      applyTheme("AUTO");
    }
  });

  el.toggleBtn.addEventListener("click", handleToggle);
  el.syncBtn.addEventListener("click", () => sendCommand("STATUS"));

  el.revealBtn.addEventListener("click", () => {
    const hidden = el.topicInput.type === "password";
    el.topicInput.type = hidden ? "text" : "password";
    el.revealBtn.textContent = hidden ? "HIDE" : "SHOW";
  });

  el.saveBtn.addEventListener("click", () => {
    const next = sanitizeTopic(el.topicInput.value);
    if (!next) {
      showFeedback("enter a valid topic");
      return;
    }
    window.history.replaceState(null, "", "#topic=" + encodeURIComponent(next));
    connect(next);
    showFeedback("connected");
  });

  el.topicInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") el.saveBtn.click();
  });

  el.copyBtn.addEventListener("click", async () => {
    const t = sanitizeTopic(el.topicInput.value || state.topic);
    if (!t) {
      showFeedback("no topic to copy");
      return;
    }
    const shareUrl = window.location.origin + window.location.pathname + "#topic=" + encodeURIComponent(t);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showFeedback("copied bookmark link");
    } catch {
      const tmp = document.createElement("input");
      tmp.value = shareUrl;
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand("copy");
      document.body.removeChild(tmp);
      showFeedback("copied bookmark link");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (isEditable(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === "Space") {
      e.preventDefault();
      handleToggle();
    } else if (e.key === "r" || e.key === "R") {
      sendCommand("STATUS");
    }
  });

  window.addEventListener("hashchange", () => {
    const t = readTopicFromHash();
    if (t && t !== state.topic) connect(t);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.topic && Date.now() - state.lastPhoneTs > 15000) {
      sendCommand("STATUS");
    }
  });

  setInterval(render, 5000);

  applyTheme(localStorage.getItem(THEME_KEY) || "AUTO");
  const initialTopic = readTopicFromHash() || sanitizeTopic(localStorage.getItem(TOPIC_KEY) || "");
  connect(initialTopic);
})();
