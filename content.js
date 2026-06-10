const EXTENSION_CLASS = "yt-cleaner-hidden";
const COUNTER_ID = "yt-cleaner-fake-comment-counter";
const FOUR_DIGIT_HANDLE_PATTERN = /^@.+\d{4}$/;
const STATS_KEY = "ytCleanerStats";
const SETTINGS_KEY = "ytCleanerSettings";
const MIN_VIDEO_SECONDS = 15 * 60;

let scheduled = false;
let filterSettingsLoaded = false;
let filterSettings = createDefaultFilterSettings();
let pendingShortsCount = 0;
let pendingShortVideosCount = 0;
let pendingFakeCommentCount = 0;
let pendingActiveWatchSeconds = 0;
let pendingPassiveWatchSeconds = 0;
let statsFlushTimer = null;
let lastWatchSnapshot = null;

const shortsContainerSelectors = [
  "ytd-reel-shelf-renderer",
  "ytd-rich-shelf-renderer",
  "ytd-shorts",
  "ytd-video-renderer",
  "ytd-grid-video-renderer",
  "ytd-rich-item-renderer",
  "yt-lockup-view-model",
  "ytd-guide-entry-renderer",
  "ytd-mini-guide-entry-renderer"
];

const videoContainerSelectors = [
  "ytd-rich-item-renderer",
  "ytd-video-renderer",
  "ytd-grid-video-renderer",
  "ytd-compact-video-renderer",
  "ytd-playlist-video-renderer",
  "ytd-reel-item-renderer",
  "ytd-rich-grid-media",
  "yt-lockup-view-model",
  "ytm-rich-item-renderer",
  "ytm-video-with-context-renderer"
];

const durationBadgeSelectors = [
  "ytd-thumbnail-overlay-time-status-renderer",
  "yt-thumbnail-overlay-time-status-renderer",
  ".ytd-thumbnail-overlay-time-status-renderer",
  ".badge-shape-wiz__text",
  ".yt-badge-shape__text",
  ".thumbnail-overlay-badge-shape__text",
  "ytd-thumbnail span",
  "ytd-thumbnail div",
  "yt-thumbnail-view-model span",
  "yt-thumbnail-view-model div",
  "a[href*='/watch'] span",
  "a[href*='/watch'] div",
  "span[aria-label*='minute']",
  "span[aria-label*='second']",
  "div[aria-label*='minute']",
  "div[aria-label*='second']"
];

const watchVideoSurfaceSelectors = [
  "ytd-watch-flexy",
  "ytd-watch-flexy #primary",
  "ytd-watch-flexy #player",
  "ytd-watch-flexy #movie_player",
  "ytd-watch-flexy .html5-video-player",
  "video.html5-main-video"
];

const watchVideoFilterExclusionSelectors = [
  "ytd-watch-flexy #primary",
  "ytd-watch-flexy #player",
  "ytd-watch-flexy #movie_player",
  "ytd-watch-flexy .html5-video-player",
  "video.html5-main-video"
];

const filterHiddenClasses = {
  fakeComments: "yt-cleaner-hidden-fake-comments",
  shorts: "yt-cleaner-hidden-shorts",
  shortVideos: "yt-cleaner-hidden-short-videos"
};

function normalizeText(text) {
  return text.replace(/\s+/g, " ").trim();
}

function isWatchPage() {
  return window.location.pathname.startsWith("/watch");
}

function createDefaultFilterSettings() {
  return {
    fakeComments: true,
    shorts: true,
    shortVideos: true
  };
}

function normalizeFilterSettings(settings) {
  return {
    ...createDefaultFilterSettings(),
    ...settings
  };
}

function getFilterHiddenClassNames() {
  return Object.values(filterHiddenClasses);
}

function syncHiddenClass(element) {
  const shouldHide = getFilterHiddenClassNames().some((className) =>
    element.classList.contains(className)
  );

  element.classList.toggle(EXTENSION_CLASS, shouldHide);
}

function hideElementForFilter(element, filterName) {
  const filterClass = filterHiddenClasses[filterName];
  const wasHiddenForFilter = element.classList.contains(filterClass);

  element.classList.add(filterClass);
  syncHiddenClass(element);

  return !wasHiddenForFilter;
}

function showElementForFilter(element, filterName) {
  element.classList.remove(filterHiddenClasses[filterName]);
  syncHiddenClass(element);
}

function showElementsForFilter(filterName) {
  const filterClass = filterHiddenClasses[filterName];

  for (const element of document.querySelectorAll(`.${filterClass}`)) {
    showElementForFilter(element, filterName);
  }
}

function clearLegacyHiddenElements() {
  for (const element of document.querySelectorAll(`.${EXTENSION_CLASS}`)) {
    syncHiddenClass(element);
  }
}

function getTodayKey() {
  return new Date().toLocaleDateString("en-CA");
}

function getWeekKey() {
  const date = new Date();
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  return date.toLocaleDateString("en-CA");
}

function getMonthKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function createWatchTimeStats() {
  return {
    total: {
      activeSeconds: 0,
      passiveSeconds: 0
    },
    today: {
      activeSeconds: 0,
      passiveSeconds: 0
    },
    week: {
      activeSeconds: 0,
      passiveSeconds: 0
    },
    month: {
      activeSeconds: 0,
      passiveSeconds: 0
    }
  };
}

function mergeWatchTimeStats(watchTime) {
  const emptyWatchTime = createWatchTimeStats();

  return {
    total: {
      ...emptyWatchTime.total,
      ...watchTime?.total
    },
    today: {
      ...emptyWatchTime.today,
      ...watchTime?.today
    },
    week: {
      ...emptyWatchTime.week,
      ...watchTime?.week
    },
    month: {
      ...emptyWatchTime.month,
      ...watchTime?.month
    }
  };
}

function createEmptyStats() {
  return {
    shorts: {
      total: 0,
      today: 0
    },
    shortVideos: {
      total: 0,
      today: 0
    },
    fakeComments: {
      total: 0,
      today: 0
    },
    watchTime: createWatchTimeStats(),
    todayKey: getTodayKey(),
    weekKey: getWeekKey(),
    monthKey: getMonthKey()
  };
}

function normalizeStats(stats) {
  const emptyStats = createEmptyStats();
  const nextStats = {
    ...emptyStats,
    ...stats,
    shorts: {
      ...emptyStats.shorts,
      ...stats?.shorts
    },
    shortVideos: {
      ...emptyStats.shortVideos,
      ...stats?.shortVideos
    },
    fakeComments: {
      ...emptyStats.fakeComments,
      ...stats?.fakeComments
    },
    watchTime: mergeWatchTimeStats(stats?.watchTime)
  };

  if (nextStats.todayKey !== emptyStats.todayKey) {
    nextStats.todayKey = emptyStats.todayKey;
    nextStats.shorts.today = 0;
    nextStats.shortVideos.today = 0;
    nextStats.fakeComments.today = 0;
    nextStats.watchTime.today = {
      activeSeconds: 0,
      passiveSeconds: 0
    };
  }

  if (nextStats.weekKey !== emptyStats.weekKey) {
    nextStats.weekKey = emptyStats.weekKey;
    nextStats.watchTime.week = {
      activeSeconds: 0,
      passiveSeconds: 0
    };
  }

  if (nextStats.monthKey !== emptyStats.monthKey) {
    nextStats.monthKey = emptyStats.monthKey;
    nextStats.watchTime.month = {
      activeSeconds: 0,
      passiveSeconds: 0
    };
  }

  return nextStats;
}

function queueStatsUpdate({
  shorts = 0,
  shortVideos = 0,
  fakeComments = 0,
  activeWatchSeconds = 0,
  passiveWatchSeconds = 0
}) {
  if (
    typeof chrome === "undefined" ||
    !chrome.storage?.local ||
    (shorts === 0 &&
      shortVideos === 0 &&
      fakeComments === 0 &&
      activeWatchSeconds === 0 &&
      passiveWatchSeconds === 0)
  ) {
    return;
  }

  pendingShortsCount += shorts;
  pendingShortVideosCount += shortVideos;
  pendingFakeCommentCount += fakeComments;
  pendingActiveWatchSeconds += activeWatchSeconds;
  pendingPassiveWatchSeconds += passiveWatchSeconds;

  if (statsFlushTimer) {
    return;
  }

  statsFlushTimer = window.setTimeout(flushStatsUpdate, 5000);
}

function flushStatsUpdate() {
  const shorts = pendingShortsCount;
  const shortVideos = pendingShortVideosCount;
  const fakeComments = pendingFakeCommentCount;
  const activeWatchSeconds = Math.round(pendingActiveWatchSeconds);
  const passiveWatchSeconds = Math.round(pendingPassiveWatchSeconds);

  pendingShortsCount = 0;
  pendingShortVideosCount = 0;
  pendingFakeCommentCount = 0;
  pendingActiveWatchSeconds = 0;
  pendingPassiveWatchSeconds = 0;
  statsFlushTimer = null;

  if (
    shorts === 0 &&
    shortVideos === 0 &&
    fakeComments === 0 &&
    activeWatchSeconds === 0 &&
    passiveWatchSeconds === 0
  ) {
    return;
  }

  chrome.storage.local.get(STATS_KEY, (stored) => {
    const stats = normalizeStats(stored[STATS_KEY]);

    stats.shorts.total += shorts;
    stats.shorts.today += shorts;
    stats.shortVideos.total += shortVideos;
    stats.shortVideos.today += shortVideos;
    stats.fakeComments.total += fakeComments;
    stats.fakeComments.today += fakeComments;
    stats.watchTime.total.activeSeconds += activeWatchSeconds;
    stats.watchTime.today.activeSeconds += activeWatchSeconds;
    stats.watchTime.week.activeSeconds += activeWatchSeconds;
    stats.watchTime.month.activeSeconds += activeWatchSeconds;
    stats.watchTime.total.passiveSeconds += passiveWatchSeconds;
    stats.watchTime.today.passiveSeconds += passiveWatchSeconds;
    stats.watchTime.week.passiveSeconds += passiveWatchSeconds;
    stats.watchTime.month.passiveSeconds += passiveWatchSeconds;

    chrome.storage.local.set({
      [STATS_KEY]: stats
    });
  });
}

function flushQueuedStatsNow() {
  if (!statsFlushTimer) {
    return;
  }

  window.clearTimeout(statsFlushTimer);
  flushStatsUpdate();
}

function getClosestContainer(element, selectors) {
  for (const selector of selectors) {
    const container = element.closest(selector);
    if (container) {
      return container;
    }
  }

  return null;
}

function getCurrentVideo() {
  return document.querySelector("video.html5-main-video") || document.querySelector("video");
}

function isInsideCurrentWatchVideoSurface(element) {
  if (!isWatchPage()) {
    return false;
  }

  const watchVideoFilterExclusionSelector = watchVideoFilterExclusionSelectors.join(",");
  if (element.closest(watchVideoFilterExclusionSelector)) {
    return true;
  }

  const video = getCurrentVideo();
  return Boolean(video && (element === video || element.contains(video) || video.contains(element)));
}

function restoreCurrentWatchVideoSurface() {
  if (!isWatchPage()) {
    return;
  }

  const surfaces = new Set();
  for (const surface of document.querySelectorAll(watchVideoSurfaceSelectors.join(","))) {
    surfaces.add(surface);
  }

  let ancestor = getCurrentVideo();
  while (ancestor && ancestor !== document.body && ancestor !== document.documentElement) {
    surfaces.add(ancestor);

    if (ancestor.matches("ytd-app, ytd-page-manager")) {
      break;
    }

    ancestor = ancestor.parentElement;
  }

  for (const surface of surfaces) {
    surface.classList.remove(EXTENSION_CLASS, ...getFilterHiddenClassNames());
  }
}

function hasShortsLabel(element) {
  const visibleText = normalizeText(element.textContent || "").toLowerCase();
  return visibleText === "shorts" || visibleText.startsWith("shorts ");
}

function hideShortsSurfaces() {
  const shortsLinks = document.querySelectorAll('a[href*="/shorts"]');
  let hiddenCount = 0;

  for (const link of shortsLinks) {
    const container = getClosestContainer(link, shortsContainerSelectors);
    if (
      container &&
      !isInsideCurrentWatchVideoSurface(container) &&
      hideElementForFilter(container, "shorts")
    ) {
      hiddenCount += 1;
    }
  }

  const possibleShortsShelves = document.querySelectorAll(
    "ytd-rich-shelf-renderer, ytd-reel-shelf-renderer, ytd-shelf-renderer"
  );

  for (const shelf of possibleShortsShelves) {
    if (
      (hasShortsLabel(shelf) || shelf.querySelector('a[href*="/shorts"]')) &&
      hideElementForFilter(shelf, "shorts")
    ) {
      hiddenCount += 1;
    }
  }

  queueStatsUpdate({
    shorts: hiddenCount
  });
}

function parseDurationSeconds(text) {
  const normalizedText = normalizeText(text);
  const durationText = normalizedText.match(/\b\d{1,2}(?::\d{2}){1,2}\b/)?.[0] || "";

  if (durationText) {
    const parts = durationText.split(":").map(Number);

    if (parts.some((part) => Number.isNaN(part))) {
      return null;
    }

    if (parts.length === 2) {
      const [minutes, seconds] = parts;
      return minutes * 60 + seconds;
    }

    const [hours, minutes, seconds] = parts;
    return hours * 3600 + minutes * 60 + seconds;
  }

  const hours = Number(normalizedText.match(/(\d+)\s*(hour|hours|stunde|stunden)/i)?.[1] || 0);
  const minutes = Number(normalizedText.match(/(\d+)\s*(minute|minutes|minuten)/i)?.[1] || 0);
  const seconds = Number(normalizedText.match(/(\d+)\s*(second|seconds|sekunde|sekunden)/i)?.[1] || 0);

  if (hours === 0 && minutes === 0 && seconds === 0) {
    return null;
  }

  return hours * 3600 + minutes * 60 + seconds;
}

function getDurationSecondsFromElement(element) {
  const durationSources = [
    element.textContent || "",
    element.getAttribute("aria-label") || "",
    element.getAttribute("title") || ""
  ];

  for (const durationSource of durationSources) {
    const durationSeconds = parseDurationSeconds(durationSource);
    if (durationSeconds !== null) {
      return durationSeconds;
    }
  }

  return null;
}

function getVideoDurationSeconds(container) {
  const durationElements = container.querySelectorAll(durationBadgeSelectors.join(","));

  for (const durationElement of durationElements) {
    const durationSeconds = getDurationSecondsFromElement(durationElement);
    if (durationSeconds !== null) {
      return durationSeconds;
    }
  }

  return null;
}

function getVideoContainers() {
  const containers = new Set();

  for (const selector of videoContainerSelectors) {
    for (const container of document.querySelectorAll(selector)) {
      containers.add(container);
    }
  }

  return containers;
}

function isTooLargeForVideoCard(element) {
  const rect = element.getBoundingClientRect();
  return rect.width > 900 || rect.height > 700;
}

function looksLikeVideoCard(element) {
  const rect = element.getBoundingClientRect();

  return (
    rect.width >= 120 &&
    rect.height >= 90 &&
    !isTooLargeForVideoCard(element) &&
    Boolean(element.querySelector("a[href*='/watch']"))
  );
}

function shouldStopCardSearch(element) {
  return (
    element === document.body ||
    element === document.documentElement ||
    element.matches("ytd-app, ytd-page-manager, ytd-browse, ytd-rich-grid-renderer, ytd-section-list-renderer, #contents")
  );
}

function getVideoCardFromDurationBadge(durationBadge) {
  const knownContainer = getClosestContainer(durationBadge, videoContainerSelectors);
  if (knownContainer) {
    return knownContainer;
  }

  let candidate = null;
  let ancestor = durationBadge.parentElement;

  while (ancestor && !shouldStopCardSearch(ancestor)) {
    if (looksLikeVideoCard(ancestor)) {
      candidate = ancestor;
    }

    ancestor = ancestor.parentElement;
  }

  return candidate;
}

function getVideoContainersFromDurationBadges() {
  const containers = new Set();
  const durationBadges = document.querySelectorAll(durationBadgeSelectors.join(","));

  for (const durationBadge of durationBadges) {
    if (isInsideCurrentWatchVideoSurface(durationBadge)) {
      continue;
    }

    const durationSeconds = getDurationSecondsFromElement(durationBadge);
    if (durationSeconds === null || durationSeconds >= MIN_VIDEO_SECONDS) {
      continue;
    }

    const container = getVideoCardFromDurationBadge(durationBadge);
    if (container) {
      containers.add(container);
    }
  }

  return containers;
}

function hideVideosShorterThanMinimum() {
  let hiddenCount = 0;
  const containers = new Set([...getVideoContainers(), ...getVideoContainersFromDurationBadges()]);

  for (const container of containers) {
    if (container.classList.contains(filterHiddenClasses.shortVideos)) {
      continue;
    }

    if (isInsideCurrentWatchVideoSurface(container)) {
      continue;
    }

    const durationSeconds = getVideoDurationSeconds(container);

    if (durationSeconds !== null && durationSeconds < MIN_VIDEO_SECONDS) {
      if (hideElementForFilter(container, "shortVideos")) {
        hiddenCount += 1;
      }
    }
  }

  queueStatsUpdate({
    shortVideos: hiddenCount
  });
}

function getCommentHandle(comment) {
  const authorLink = comment.querySelector('a[href^="/@"]');

  if (authorLink) {
    const handleFromHref = authorLink.getAttribute("href")?.match(/^\/(@[^/?#]+)/)?.[1];
    if (handleFromHref) {
      return handleFromHref;
    }
  }

  const authorText = comment.querySelector("#author-text, #author-text span");
  return normalizeText(authorText?.textContent || "");
}

function isFakeProfileComment(comment) {
  const handle = getCommentHandle(comment);
  return FOUR_DIGIT_HANDLE_PATTERN.test(handle);
}

function getCommentElements() {
  const commentThreads = document.querySelectorAll("ytd-comment-thread-renderer");
  if (commentThreads.length > 0) {
    return commentThreads;
  }

  return document.querySelectorAll("ytd-comment-view-model");
}

function getCommentsRoot() {
  return document.querySelector("ytd-comments#comments") || document.querySelector("#comments");
}

function getCounterAnchor() {
  return (
    document.querySelector("ytd-watch-metadata #bottom-row") ||
    document.querySelector("ytd-watch-metadata") ||
    document.querySelector("#above-the-fold") ||
    getCommentsRoot()
  );
}

function ensureCounter() {
  let counter = document.getElementById(COUNTER_ID);

  if (counter) {
    return counter;
  }

  const anchor = getCounterAnchor();
  if (!anchor) {
    return null;
  }

  counter = document.createElement("div");
  counter.id = COUNTER_ID;
  counter.setAttribute("role", "status");
  counter.setAttribute("aria-live", "polite");
  anchor.insertAdjacentElement("afterend", counter);
  return counter;
}

function updateCounter(hiddenCount) {
  const counter = ensureCounter();
  if (!counter) {
    return;
  }

  const message = `${hiddenCount} fake profile comment${hiddenCount === 1 ? "" : "s"} hidden`;
  const hidden = !isWatchPage() || !filterSettings.fakeComments;

  if (counter.textContent !== message) {
    counter.textContent = message;
  }

  if (counter.hidden !== hidden) {
    counter.hidden = hidden;
  }
}

function hideExistingCounter() {
  const counter = document.getElementById(COUNTER_ID);
  if (counter) {
    counter.hidden = true;
  }
}

function hideFakeProfileComments() {
  let currentHiddenCount = 0;
  let newlyHiddenCount = 0;

  for (const comment of getCommentElements()) {
    if (isFakeProfileComment(comment)) {
      if (hideElementForFilter(comment, "fakeComments")) {
        newlyHiddenCount += 1;
      }
      currentHiddenCount += 1;
    } else {
      showElementForFilter(comment, "fakeComments");
    }
  }

  queueStatsUpdate({
    fakeComments: newlyHiddenCount
  });
  updateCounter(currentHiddenCount);
}

function getVideoKey(video) {
  return `${window.location.href}|${video.currentSrc || video.src || "video"}`;
}

function isVideoPlaying(video) {
  return video && !video.paused && !video.ended && video.readyState >= 2;
}

function shouldTrackWatchTime(video) {
  return (
    isWatchPage() &&
    !document.querySelector(".ad-showing") &&
    isVideoPlaying(video)
  );
}

function createWatchSnapshot(video) {
  if (!video) {
    return null;
  }

  return {
    hidden: document.hidden,
    time: video.currentTime,
    videoKey: getVideoKey(video)
  };
}

function recordWatchTime() {
  const video = getCurrentVideo();
  const currentSnapshot = createWatchSnapshot(video);

  if (!currentSnapshot || !lastWatchSnapshot || currentSnapshot.videoKey !== lastWatchSnapshot.videoKey) {
    lastWatchSnapshot = currentSnapshot;
    return;
  }

  const elapsedSeconds = currentSnapshot.time - lastWatchSnapshot.time;

  if (elapsedSeconds > 0 && elapsedSeconds < 3600 && shouldTrackWatchTime(video)) {
    queueStatsUpdate({
      activeWatchSeconds: lastWatchSnapshot.hidden ? 0 : elapsedSeconds,
      passiveWatchSeconds: lastWatchSnapshot.hidden ? elapsedSeconds : 0
    });
  }

  lastWatchSnapshot = currentSnapshot;
}

function resetWatchTimer() {
  recordWatchTime();
  flushQueuedStatsNow();
  lastWatchSnapshot = createWatchSnapshot(getCurrentVideo());
}

function applyDisabledFilters() {
  if (!filterSettings.shorts) {
    showElementsForFilter("shorts");
  }

  if (!filterSettings.shortVideos) {
    showElementsForFilter("shortVideos");
  }

  if (!filterSettings.fakeComments) {
    showElementsForFilter("fakeComments");
    hideExistingCounter();
  }
}

function runCleanup() {
  scheduled = false;

  if (!filterSettingsLoaded) {
    recordWatchTime();
    return;
  }

  clearLegacyHiddenElements();
  restoreCurrentWatchVideoSurface();
  applyDisabledFilters();

  if (filterSettings.shorts) {
    hideShortsSurfaces();
  }

  if (filterSettings.shortVideos) {
    hideVideosShorterThanMinimum();
  }

  restoreCurrentWatchVideoSurface();

  if (filterSettings.fakeComments) {
    hideFakeProfileComments();
  }

  recordWatchTime();
}

function scheduleCleanup() {
  if (scheduled) {
    return;
  }

  scheduled = true;
  window.requestAnimationFrame(runCleanup);
}

const observer = new MutationObserver(scheduleCleanup);

observer.observe(document.documentElement, {
  childList: true,
  subtree: true
});

window.addEventListener("yt-navigate-finish", scheduleCleanup);
window.addEventListener("yt-navigate-finish", resetWatchTimer);
window.addEventListener("popstate", scheduleCleanup);
window.addEventListener("popstate", resetWatchTimer);
window.addEventListener("pagehide", () => {
  recordWatchTime();
  flushQueuedStatsNow();
});
document.addEventListener("visibilitychange", resetWatchTimer);

window.setInterval(recordWatchTime, 1000);

function loadFilterSettings() {
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    filterSettings = createDefaultFilterSettings();
    filterSettingsLoaded = true;
    scheduleCleanup();
    return;
  }

  chrome.storage.local.get(SETTINGS_KEY, (stored) => {
    filterSettings = normalizeFilterSettings(stored[SETTINGS_KEY]);
    filterSettingsLoaded = true;
    scheduleCleanup();
  });
}

if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[SETTINGS_KEY]) {
      return;
    }

    filterSettings = normalizeFilterSettings(changes[SETTINGS_KEY].newValue);
    filterSettingsLoaded = true;
    scheduleCleanup();
  });
}

loadFilterSettings();
