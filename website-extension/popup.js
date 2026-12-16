const API_URL = "http://127.0.0.1:8000";
const DASHBOARD_URL = "http://localhost:5173";

const $ = (id) => document.getElementById(id);

// ==========================================
// CONFIGURATION
// ==========================================

const CATEGORIES = {
  educational: "Educational",
  entertainment: "Entertainment",
  focus_support: "Focus Support",
  uncertain: "Uncertain",
};

const WEBSITE_NAMES = {
  "youtube.com": "YouTube",
  "geeksforgeeks.org": "GeeksforGeeks",
  "leetcode.com": "LeetCode",
  "wikipedia.org": "Wikipedia",
  "coursera.org": "Coursera",
  "khanacademy.org": "Khan Academy",
  "w3schools.com": "W3Schools",
  "pomofocus.io": "Pomofocus",
  "stackoverflow.com": "Stack Overflow",
  "freecodecamp.org": "freeCodeCamp",
  "pinterest.com": "Pinterest",
  "github.com": "GitHub",
  "medium.com": "Medium",
  "amazon.in": "Amazon",
  "amazon.com": "Amazon",
  "flipkart.com": "Flipkart",
  "udemy.com": "Udemy",
  "hackerrank.com": "HackerRank",
  "codechef.com": "CodeChef",
  "codeforces.com": "Codeforces",
  "programiz.com": "Programiz",
  "tutorialspoint.com": "TutorialsPoint",
  "developer.mozilla.org": "MDN Web Docs",
  "docs.python.org": "Python Documentation",
  "bbc.com": "BBC",
  "reuters.com": "Reuters",
};

const PRIVATE_SERVICES = [
  "chatgpt.com",
  "claude.ai",
  "gemini.google.com",
  "mail.google.com",
  "drive.google.com",
  "docs.google.com",
  "web.whatsapp.com",
  "messenger.com",
  "outlook.live.com",
  "outlook.office.com",
  "discord.com",
  "slack.com",
];

// ==========================================
// APPLICATION STATE
// ==========================================

let extensionToken = null;
let expiresAt = 0;
let connected = false;

let category = null;
let mode = "stopped";

let controller = null;
let timer = null;
let startedAt = null;
let generation = 0;

let selectedPage = null;
let completedSession = null;
let savingSession = false;
let sessionSaved = false;
let autoSaveEnabled = false;

const totals = {
  educational: 0,
  entertainment: 0,
  focus_support: 0,
  uncertain: 0,
};

// ==========================================
// STATUS MESSAGES
// ==========================================

function showStatus(message, error = false) {
  $("status-message").textContent = message;

  $("status-message").style.color = error ? "#ad4444" : "#527661";
}

function showDisconnected(message = "") {
  connected = false;

  $("disconnected").hidden = false;
  $("connected").hidden = true;

  showStatus(message, Boolean(message));
}

function showConnected(studentName) {
  connected = true;

  $("disconnected").hidden = true;
  $("connected").hidden = false;

  $("welcome").textContent = `Connected · ${studentName || "Student"}`;
}

// ==========================================
// AUTHORIZATION
// ==========================================

async function clearAuthorization() {
  stopSession();

  extensionToken = null;
  expiresAt = 0;
  connected = false;

  await chrome.storage.session.remove([
    "extensionToken",
    "studentName",
    "expiresAt",
  ]);
}

async function apiRequest(path, method = "GET", body = null, signal) {
  if (
    !extensionToken ||
    !Number.isFinite(expiresAt) ||
    Date.now() >= expiresAt
  ) {
    throw new Error("Authorization expired. Reconnect through Smart Study.");
  }

  const headers = {
    Authorization: `Bearer ${extensionToken}`,
  };

  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body === null ? undefined : JSON.stringify(body),
    signal,
    cache: "no-store",
  });

  if ([401, 403].includes(response.status)) {
    await clearAuthorization();

    showDisconnected("Authorization expired or revoked.");

    throw new Error("Reconnect through Smart Study.");
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : `Request failed (${response.status})`,
    );
  }

  return data;
}

// ==========================================
// WEBSITE IDENTIFICATION
// ==========================================

function matchesDomain(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function identifyWebsite(hostname) {
  const domain = hostname.toLowerCase().replace(/^www\./, "");

  const matched = Object.keys(WEBSITE_NAMES).find((site) =>
    matchesDomain(domain, site),
  );

  return matched ? WEBSITE_NAMES[matched] : domain;
}

// ==========================================
// PUBLIC PAGE VALIDATION
// ==========================================

function validatePublicPage(url) {
  if (url.protocol !== "https:") {
    throw new Error("Open a public HTTPS webpage.");
  }

  const host = url.hostname.toLowerCase();

  if (
    !host.includes(".") ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^[\d.]+$/.test(host) ||
    url.username ||
    url.password
  ) {
    throw new Error("Local and private network pages are excluded.");
  }

  if (PRIVATE_SERVICES.some((domain) => matchesDomain(host, domain))) {
    throw new Error("Private communication and document pages are excluded.");
  }

  const excludedPath =
    /\/(login|signin|sign-in|signup|account|accounts|settings|messages|inbox|checkout|password|notifications|profile|dashboard|submissions|history|mail|direct)(\/|$)/i;

  if (excludedPath.test(decodeURIComponent(url.pathname))) {
    throw new Error("Private or account-specific pages are excluded.");
  }

  return identifyWebsite(host);
}

// ==========================================
// RECOGNIZED PUBLIC RESOURCE TYPES
// ==========================================

function isRecognizedPublicResource(url) {
  const host = url.hostname;
  const path = url.pathname;

  if (matchesDomain(host, "youtube.com")) {
    return path === "/watch" && url.searchParams.has("v");
  }

  if (matchesDomain(host, "leetcode.com")) {
    return (
      path === "/" ||
      /^\/problemset\/?$/.test(path) ||
      /^\/problems\/[^/]+\/?$/.test(path) ||
      /^\/problems\/[^/]+\/description\/?$/.test(path)
    );
  }

  if (matchesDomain(host, "wikipedia.org")) {
    return path.startsWith("/wiki/") && !path.includes(":");
  }

  if (
    matchesDomain(host, "docs.python.org") ||
    matchesDomain(host, "developer.mozilla.org")
  ) {
    return true;
  }

  if (matchesDomain(host, "geeksforgeeks.org")) {
    return path.startsWith("/dsa/") || path.startsWith("/python/");
  }

  if (matchesDomain(host, "stackoverflow.com")) {
    return /^\/questions\/\d+/.test(path);
  }

  if (matchesDomain(host, "freecodecamp.org")) {
    return path.startsWith("/news/");
  }

  return false;
}

// ==========================================
// IMPROVED PUBLIC METADATA EXTRACTOR
// ==========================================

function extractPublicMetadata() {
  function clean(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function meta(selector) {
    return clean(document.querySelector(selector)?.content);
  }

  function firstUseful(...values) {
    return (
      values
        .map(clean)
        .find(
          (value) =>
            value.length >= 3 && !/^(youtube|loading|home)$/i.test(value),
        ) || ""
    );
  }

  // ----------------------------------------
  // PRIVACY CHECKS
  // ----------------------------------------

  const robots = [
    meta('meta[name="robots"]'),
    meta('meta[name="googlebot"]'),
  ].join(" ");

  if (
    /\b(noindex|none)\b/i.test(robots) ||
    document.querySelector('input[type="password"]')
  ) {
    return { excluded: true };
  }

  // ----------------------------------------
  // STANDARD PUBLIC METADATA
  // ----------------------------------------

  const ogTitle = meta('meta[property="og:title"]');

  const ogDescription = meta('meta[property="og:description"]');

  const standardDescription = meta('meta[name="description"]');

  const twitterTitle = meta('meta[name="twitter:title"]');

  const twitterDescription = meta('meta[name="twitter:description"]');

  // ----------------------------------------
  // STRUCTURED PUBLIC METADATA
  // ----------------------------------------

  const structured = [];

  function collect(value, depth = 0) {
    if (!value || depth > 8) return;

    if (Array.isArray(value)) {
      value.forEach((item) => collect(item, depth + 1));

      return;
    }

    if (typeof value !== "object") return;

    const types = Array.isArray(value["@type"])
      ? value["@type"]
      : [value["@type"]];

    const resourceTypes = [
      "VideoObject",
      "Article",
      "NewsArticle",
      "TechArticle",
      "BlogPosting",
      "Course",
      "LearningResource",
    ];

    if (types.some((type) => resourceTypes.includes(type))) {
      structured.push(value);
    }

    if (value["@graph"]) {
      collect(value["@graph"], depth + 1);
    }

    if (value.mainEntity) {
      collect(value.mainEntity, depth + 1);
    }
  }

  document
    .querySelectorAll('script[type="application/ld+json"]')
    .forEach((script) => {
      try {
        collect(JSON.parse(script.textContent));
      } catch {
        // Invalid structured metadata is ignored.
      }
    });

  // ----------------------------------------
  // YOUTUBE-SPECIFIC PUBLIC VIDEO METADATA
  // ----------------------------------------

  const host = location.hostname;

  const isYouTube = host === "youtube.com" || host.endsWith(".youtube.com");

  if (isYouTube && location.pathname === "/watch") {
    const videoTitle = clean(
      document.querySelector("ytd-watch-metadata h1")?.textContent,
    );

    const videoData = structured.find((item) => {
      const type = item["@type"];

      return (
        type === "VideoObject" ||
        (Array.isArray(type) && type.includes("VideoObject"))
      );
    });

    const browserTitle = clean(document.title).replace(/\s*-\s*YouTube$/i, "");

    const title = firstUseful(
      videoTitle,

      meta('meta[itemprop="name"]'),

      videoData?.name,

      browserTitle,

      ogTitle,

      twitterTitle,
    );

    const description = firstUseful(
      videoData?.description,

      meta('meta[itemprop="description"]'),

      standardDescription,

      ogDescription,

      twitterDescription,
    );

    if (!title) {
      return {
        excluded: false,

        ready: false,
      };
    }

    return {
      excluded: false,
      ready: true,
      title: title.slice(0, 300),
      description: description.slice(0, 500),
      source: "YouTube public video metadata",
    };
  }

  // ----------------------------------------
  // GENERAL PUBLIC RESOURCE METADATA
  // ----------------------------------------

  const resource = structured[0];

  const title = firstUseful(
    resource?.headline,

    resource?.name,

    ogTitle,

    twitterTitle,

    document.title,
  );

  const description = firstUseful(
    resource?.description,

    standardDescription,

    ogDescription,

    twitterDescription,
  );

  if (!title && !description) {
    return {
      excluded: false,

      ready: false,
    };
  }

  return {
    excluded: false,

    ready: true,

    title: title.slice(0, 300),

    description: description.slice(0, 500),

    source: resource
      ? "Structured public metadata"
      : "Standard public metadata",
  };
}

// ==========================================
// VERIFY CURRENT PAGE
// ==========================================

async function verifySelectedPage(page) {
  const tab = await chrome.tabs.get(page.tabId);

  if (!tab.active || tab.incognito || tab.url !== page.pageUrl) {
    throw new Error("The webpage changed. Reopen Focus.");
  }
}

// ==========================================
// READ SELECTED PUBLIC RESOURCE
// ==========================================

async function getSelectedPage(requestGeneration) {
  const [tab] = await chrome.tabs.query({
    active: true,

    currentWindow: true,
  });

  if (!Number.isInteger(tab?.id) || !tab.url || tab.incognito) {
    throw new Error("Open Focus directly on a public webpage.");
  }

  const url = new URL(tab.url);

  const website = validatePublicPage(url);

  const page = {
    website,

    domain: url.hostname,

    tabId: tab.id,

    pageUrl: tab.url,
  };

  // Only recognized public-resource routes
  // are analyzed automatically.
  // Other pages need explicit public-content approval.

  if (!isRecognizedPublicResource(url)) {
    const approved = window.confirm(
      `Analyze public content on ${website}?\n\n` +
        "Continue only if this page is public " +
        "and contains no personal information.",
    );

    if (!approved) {
      throw new Error("Page analysis cancelled.");
    }
  }

  // Allow dynamic public metadata a short
  // time to become available.
  // No background or continuous extraction.

  let content = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (document.hidden || requestGeneration !== generation) {
      throw new Error("Analysis cancelled.");
    }

    await verifySelectedPage(page);

    const results = await chrome.scripting.executeScript({
      target: {
        tabId: tab.id,
      },

      func: extractPublicMetadata,
    });

    content = results[0]?.result;

    if (content?.excluded) {
      throw new Error("This page is excluded from analysis.");
    }

    if (content?.ready) {
      break;
    }

    if (attempt < 2) {
      showStatus("Waiting for public page metadata...");

      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  if (!content?.ready) {
    throw new Error("Meaningful page metadata unavailable.");
  }

  await verifySelectedPage(page);

  return {
    ...page,

    title: content.title,

    description: content.description,

    source: content.source,
  };
}

// ==========================================
// FORMAT PERSONAL TIMER
// ==========================================

function formatTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);

  return [
    Math.floor(seconds / 3600),

    Math.floor((seconds % 3600) / 60),

    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

// ==========================================
// UPDATE TIMER AND CATEGORY BARS
// ==========================================

function updateTimer() {
  const currentTotals = {};

  let total = 0;

  for (const key of Object.keys(totals)) {
    const current =
      totals[key] +
      (mode === "running" && category === key && startedAt !== null
        ? performance.now() - startedAt
        : 0);

    currentTotals[key] = current;

    total += current;

    $(`${key}-time`).textContent = formatTime(current);
  }

  $("session-timer").textContent = formatTime(total);

  for (const key of Object.keys(totals)) {
    const percentage = total > 0 ? (currentTotals[key] / total) * 100 : 0;

    $(`${key}-bar`).style.width = `${percentage}%`;
  }
}

function settleTime() {
  if (mode === "running" && category && startedAt !== null) {
    totals[category] += performance.now() - startedAt;
  }

  startedAt = null;
}

// ==========================================
// UPDATE CONTROL BUTTONS
// ==========================================

function updateControls() {
  $("start-button").hidden = mode !== "stopped";

  $("pause-button").disabled = !["running", "paused"].includes(mode);

  $("stop-button").disabled = mode === "stopped";

  $("pause-button").textContent = mode === "paused" ? "Resume" : "Pause";

  $("active-status").textContent =
    mode === "running"
      ? "Active"
      : mode === "paused"
        ? "Paused"
        : mode === "analyzing"
          ? "Analyzing"
          : "Inactive";

  $("active-status").className =
    mode === "running"
      ? "status active"
      : mode === "paused"
        ? "status paused"
        : mode === "analyzing"
          ? "status analyzing"
          : "status";
}

// ==========================================
// STOP SESSION
// ==========================================

function stopSession() {
  generation += 1;

  controller?.abort();

  controller = null;

  settleTime();

  clearInterval(timer);

  timer = null;

  mode = "stopped";

  selectedPage = null;

  $("session-category").textContent = "Session stopped";

  updateTimer();

  updateControls();
}

// ==========================================
// DISPLAY CLASSIFICATION RESULT
// ==========================================

function displayResult(page, result) {
  category = Object.hasOwn(CATEGORIES, result.category)
    ? result.category
    : "uncertain";

  const confidence = Math.max(
    0,
    Math.min(100, Number(result.confidence || 0) * 100),
  );

  $("website-name").textContent = page.website;

  $("website-domain").textContent = page.domain;

  $("website-icon").textContent = page.website.charAt(0).toUpperCase();

  $("page-title").textContent = page.title;

  $("category").textContent = CATEGORIES[category];

  $("category").className = `category ${category}`;

  $("confidence").textContent = `${confidence.toFixed(2)}%`;

  $("confidence-bar").style.width = `${confidence}%`;

  $("latency").textContent = `${result.inference_ms ?? "—"} ms`;

  $("device").textContent = result.device || "—";

  $("probabilities").replaceChildren();

  for (const [label, score] of Object.entries(result.probabilities || {})) {
    const row = document.createElement("div");

    row.className = "detail-row";

    const name = document.createElement("span");

    name.textContent = CATEGORIES[label] || label;

    const value = document.createElement("strong");

    value.textContent = `${(Number(score) * 100).toFixed(2)}%`;

    row.append(name, value);

    $("probabilities").append(row);
  }

  $("website-card").hidden = false;
}

// ==========================================
// AUTOMATIC PUBLIC RESOURCE CLASSIFICATION
// ==========================================

async function analyzeCurrentWebsite() {
  if (!connected || document.hidden) {
    return;
  }

  stopSession();

  const requestGeneration = ++generation;

  mode = "analyzing";

  $("website-card").hidden = true;

  updateControls();

  showStatus("Extracting public resource metadata...");

  try {
    const page = await getSelectedPage(requestGeneration);

    if (requestGeneration !== generation || document.hidden) {
      return;
    }

    await verifySelectedPage(page);

    if (requestGeneration !== generation || document.hidden) {
      return;
    }

    // --------------------------------------
    // PUBLIC YOUTUBE TEST DIAGNOSTIC
    // --------------------------------------

    if (
      matchesDomain(page.domain, "youtube.com") &&
      page.title.toLowerCase().includes("python")
    ) {
      console.log("PUBLIC YOUTUBE TEST INPUT:", {
        title: page.title,
        description: page.description,
        source: page.source,
      });
    }

    // --------------------------------------
    // SEND MEANINGFUL CONTENT TO BERT
    // --------------------------------------

    controller = new AbortController();

    showStatus(`Classifying ${page.website} with BERT...`);

    const result = await apiRequest(
      "/extension/website/classify",

      "POST",

      {
        title: page.title,

        description: page.description,
      },

      controller.signal,
    );

    if (requestGeneration !== generation || document.hidden) {
      return;
    }

    await verifySelectedPage(page);

    if (requestGeneration !== generation || document.hidden) {
      return;
    }

    controller = null;

    displayResult(page, result);

    selectedPage = page;

    mode = "running";

    startedAt = performance.now();

    $("session-category").textContent = CATEGORIES[category] + " session";

    timer = setInterval(() => {
      if (document.hidden || Date.now() >= expiresAt) {
        stopSession();

        return;
      }

      updateTimer();
    }, 250);

    updateControls();

    updateTimer();

    showStatus(`Classified using ${page.source}.`);
  } catch (error) {
    if (requestGeneration !== generation) {
      return;
    }

    stopSession();

    showStatus(error.message, true);
  }
}

// ==========================================
// RESTART ANALYSIS
// ==========================================

// ==========================================
// START NEW PERSONAL SESSION
// ==========================================

$("start-button").addEventListener("click", () => {
  if (savingSession || (completedSession && !sessionSaved)) {
    return;
  }

  if (sessionSaved) {
    for (const key of Object.keys(totals)) {
      totals[key] = 0;
    }

    resetSessionStorage();
    updateTimer();
  }

  analyzeCurrentWebsite();
});

// ==========================================
// PAUSE AND RESUME
// ==========================================

$("pause-button").addEventListener(
  "click",

  async () => {
    if (Date.now() >= expiresAt) {
      stopSession();

      showStatus("Authorization expired. Reconnect.", true);

      return;
    }

    if (mode === "running") {
      settleTime();

      mode = "paused";

      $("session-category").textContent = "Session paused";

      showStatus("Session paused.");
    } else if (mode === "paused") {
      await analyzeCurrentWebsite();

      return;
    }

    updateTimer();

    updateControls();
  },
);

// ==========================================
// PREPARE PERSONAL SESSION SUMMARY
// ==========================================

function prepareCompletedSession() {
  if (completedSession || sessionSaved || savingSession) {
    return;
  }

  const educational = Math.floor(totals.educational);

  const entertainment = Math.floor(totals.entertainment);

  const focusSupport = Math.floor(totals.focus_support);

  const uncertain = Math.floor(totals.uncertain);

  const total = educational + entertainment + focusSupport + uncertain;

  if (total < 1000) {
    return;
  }

  completedSession = {
    session_key: crypto.randomUUID(),
    total_ms: total,
    educational_ms: educational,
    entertainment_ms: entertainment,
    focus_support_ms: focusSupport,
    uncertain_ms: uncertain,
  };

  $("save-session-card").hidden = false;

  $("save-session-duration").textContent = formatTime(total);

  $("save-session-button").disabled = false;

  $("save-session-message").textContent =
    "Your session summary is ready to save.";

  $("save-session-message").style.color = "#8068ad";

  $("start-button").disabled = true;
  $("reset-button").disabled = true;
}

// ==========================================
// SAVE COMPLETED SESSION
// ==========================================

// ==========================================
// SAVE COMPLETED PERSONAL SESSION
// ==========================================

async function saveCompletedSession() {

  if (
    !completedSession ||
    savingSession ||
    sessionSaved
  ) {
    return false;
  }

  savingSession = true;

  $("save-session-button").disabled = true;

  $("discard-session-button").disabled = true;

  $("start-button").disabled = true;

  $("reset-button").disabled = true;

  $("save-session-message").textContent =
    "Saving your session...";

  updateAutoSaveStatus(

    "Saving session to Smart Study...",

    "saving"

  );

  try {

    const result = await apiRequest(

      "/extension/website/sessions",

      "POST",

      completedSession

    );

    if (!result.session?.id) {

      throw new Error(
        "Server did not confirm the saved session."
      );

    }

    sessionSaved = true;

    $("save-session-message").textContent =
      "Session saved successfully!";

    $("save-session-message").style.color =
      "#527661";

    $("save-session-button").textContent =
      "Saved Successfully";

    $("discard-session-button").hidden = true;

    $("start-button").disabled = false;

    $("reset-button").disabled = false;

    updateAutoSaveStatus(

      "Session successfully saved to PostgreSQL.",

      "saved"

    );

    return true;

  } catch (error) {

    $("save-session-message").textContent =
      error.message || "Unable to save session.";

    $("save-session-message").style.color =
      "#ad4444";

    $("save-session-button").disabled = false;

    $("discard-session-button").disabled = false;

    updateAutoSaveStatus(

      "Automatic saving failed. Retry using Save Session.",

      "error"

    );

    return false;

  } finally {

    savingSession = false;

  }

}

// ==========================================
// RESET SESSION STORAGE STATE
// ==========================================

function resetSessionStorage() {
  completedSession = null;
  sessionSaved = false;

  $("save-session-card").hidden = true;

  $("save-session-button").disabled = false;

  $("save-session-button").textContent = "Save Session";

  $("discard-session-button").hidden = false;
  $("discard-session-button").disabled = false;

  $("save-session-message").textContent = "";

  $("start-button").disabled = false;
  $("reset-button").disabled = false;
}

// ==========================================
// DISCARD UNSAVED SESSION
// ==========================================

function discardCompletedSession() {
  if (savingSession) {
    return;
  }

  for (const key of Object.keys(totals)) {
    totals[key] = 0;
  }

  category = null;

  resetSessionStorage();

  updateTimer();

  $("session-category").textContent = "No active session";

  showStatus("Session discarded.");
}

// ==========================================
// SAVE AND DISCARD EVENTS
// ==========================================

$("save-session-button").addEventListener("click", saveCompletedSession);

$("discard-session-button").addEventListener("click", discardCompletedSession);
// ==========================================
// STOP BUTTON
// ==========================================

// ==========================================
// STOP BUTTON
// ==========================================

// ==========================================
// STOP AND AUTOMATICALLY SAVE SESSION
// ==========================================

$("stop-button").addEventListener(

  "click",

  async () => {

    if (savingSession) {
      return;
    }

    stopSession();

    prepareCompletedSession();

    if (!completedSession) {

      updateAutoSaveStatus(

        "Session must be at least one second long."

      );

      return;

    }

    if (autoSaveEnabled) {

      showStatus(
        "Session completed. Saving automatically..."
      );

      const saved = await saveCompletedSession();

      if (saved) {

        showStatus(
          "Session stopped and saved successfully."
        );

      }

    } else {

      showStatus(
        "Session stopped. Review your summary."
      );

    }

  }

);

// ==========================================
// RESET SESSION
// ==========================================

// ==========================================
// RESET SESSION
// ==========================================

$("reset-button").addEventListener("click", () => {
  if (savingSession) {
    return;
  }

  stopSession();

  for (const key of Object.keys(totals)) {
    totals[key] = 0;
  }

  category = null;

  resetSessionStorage();

  $("website-card").hidden = true;

  $("session-category").textContent = "No active session";

  updateTimer();

  showStatus("Session reset.");
});

// ==========================================
// OPEN SMART STUDY DASHBOARD
// ==========================================

function openDashboard() {
  stopSession();

  chrome.tabs.create({
    url: DASHBOARD_URL,
  });
}

$("open-dashboard").addEventListener("click", openDashboard);

$("dashboard-button").addEventListener("click", openDashboard);

// ==========================================
// INITIALIZE ACCOUNT
// ==========================================

async function initialize() {
  try {
    const session = await chrome.storage.session.get([
      "extensionToken",

      "studentName",

      "expiresAt",
    ]);

    extensionToken = session.extensionToken || null;

    expiresAt = Date.parse(session.expiresAt || "");

    if (
      !extensionToken ||
      !Number.isFinite(expiresAt) ||
      Date.now() >= expiresAt
    ) {
      await clearAuthorization();

      showDisconnected();

      return;
    }

    showStatus("Verifying Smart Study connection...");

    await apiRequest("/extension/website/status");

    showConnected(session.studentName);
    await initializeAutoSave();

    updateControls();

    updateTimer();

    await analyzeCurrentWebsite();
  } catch (error) {
    showDisconnected(error.message);
  }
}

// ==========================================
// STOP IF SELECTED TAB CHANGES
// ==========================================

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (
    selectedPage &&
    selectedPage.tabId === tabId &&
    (changeInfo.url || changeInfo.status === "loading")
  ) {
    stopSession();

    $("website-card").hidden = true;

    showStatus("Page changed. Reopen Focus to analyze.");
  }
});

chrome.tabs.onActivated.addListener(() => {
  if (selectedPage) {
    stopSession();

    $("website-card").hidden = true;
  }
});

// ==========================================
// CLEANUP WHEN POPUP CLOSES
// ==========================================

document.addEventListener(
  "visibilitychange",

  () => {
    if (document.hidden) {
      stopSession();
    }
  },
);

window.addEventListener(
  "pagehide",

  stopSession,
);
// ==========================================
// AUTO-SAVE PREFERENCE
// ==========================================

function updateAutoSaveStatus(message, state = "") {

  const element = $("autosave-status");

  element.textContent = message;

  element.className = state;

}


async function initializeAutoSave() {

  try {

    const settings = await chrome.storage.local.get([
      "autoSaveEnabled"
    ]);

    autoSaveEnabled =
      settings.autoSaveEnabled === true;

    $("auto-save-toggle").checked =
      autoSaveEnabled;

    updateAutoSaveStatus(

      autoSaveEnabled
        ? "Auto-save enabled"
        : "Auto-save disabled"

    );

  } catch (error) {

    autoSaveEnabled = false;

    $("auto-save-toggle").checked = false;

    updateAutoSaveStatus(
      "Unable to load preference.",
      "error"
    );

  }

}


// ==========================================
// CHANGE AUTO-SAVE PREFERENCE
// ==========================================

$("auto-save-toggle").addEventListener(

  "change",

  async (event) => {

    autoSaveEnabled = event.target.checked;

    try {

      await chrome.storage.local.set({

        autoSaveEnabled

      });

      updateAutoSaveStatus(

        autoSaveEnabled
          ? "Completed sessions will be saved automatically."
          : "Automatic saving disabled."

      );

    } catch (error) {

      autoSaveEnabled = false;

      $("auto-save-toggle").checked = false;

      updateAutoSaveStatus(

        "Unable to save preference.",

        "error"

      );

    }

  }

);
// ==========================================
// START APPLICATION
// ==========================================

initialize();
