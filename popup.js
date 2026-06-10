const STATS_KEY = "ytCleanerStats";
const SETTINGS_KEY = "ytCleanerSettings";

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

function createDefaultFilterSettings() {
  return {
    fakeComments: true,
    shorts: true,
    shortVideos: true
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

function normalizeFilterSettings(settings) {
  return {
    ...createDefaultFilterSettings(),
    ...settings
  };
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(value);
}

function setText(id, value) {
  document.getElementById(id).textContent = value;
}

function formatDuration(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

function renderWatchPeriod(period, prefix) {
  setText(`${prefix}-active`, formatDuration(period.activeSeconds));
  setText(`${prefix}-passive`, formatDuration(period.passiveSeconds));
}

function renderStats(stats) {
  setText("shorts-total", formatNumber(stats.shorts.total));
  setText("shorts-today", formatNumber(stats.shorts.today));
  setText("short-videos-total", formatNumber(stats.shortVideos.total));
  setText("short-videos-today", formatNumber(stats.shortVideos.today));
  setText("comments-total", formatNumber(stats.fakeComments.total));
  setText("comments-today", formatNumber(stats.fakeComments.today));
  renderWatchPeriod(stats.watchTime.today, "watch-today");
  renderWatchPeriod(stats.watchTime.week, "watch-week");
  renderWatchPeriod(stats.watchTime.month, "watch-month");
  renderWatchPeriod(stats.watchTime.total, "watch-total");
  setText("date-label", `Today: ${stats.todayKey}`);
}

function renderFilterSettings(settings) {
  document.getElementById("filter-fake-comments").checked = settings.fakeComments;
  document.getElementById("filter-shorts").checked = settings.shorts;
  document.getElementById("filter-short-videos").checked = settings.shortVideos;
}

function getFilterSettingsFromInputs() {
  return {
    fakeComments: document.getElementById("filter-fake-comments").checked,
    shorts: document.getElementById("filter-shorts").checked,
    shortVideos: document.getElementById("filter-short-videos").checked
  };
}

function saveFilterSettings() {
  chrome.storage.local.set({
    [SETTINGS_KEY]: getFilterSettingsFromInputs()
  });
}

for (const input of document.querySelectorAll("[id^='filter-']")) {
  input.addEventListener("change", saveFilterSettings);
}

chrome.storage.local.get([STATS_KEY, SETTINGS_KEY], (stored) => {
  const stats = normalizeStats(stored[STATS_KEY]);
  const filterSettings = normalizeFilterSettings(stored[SETTINGS_KEY]);

  renderStats(stats);
  renderFilterSettings(filterSettings);

  if (stored[STATS_KEY]?.todayKey !== stats.todayKey) {
    chrome.storage.local.set({
      [STATS_KEY]: stats
    });
  }

  if (!stored[SETTINGS_KEY]) {
    chrome.storage.local.set({
      [SETTINGS_KEY]: filterSettings
    });
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }

  if (changes[STATS_KEY]) {
    renderStats(normalizeStats(changes[STATS_KEY].newValue));
  }

  if (changes[SETTINGS_KEY]) {
    renderFilterSettings(normalizeFilterSettings(changes[SETTINGS_KEY].newValue));
  }
});
