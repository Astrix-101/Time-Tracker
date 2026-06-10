/**
 * Service Worker — Time Tracker
 * 
 * Captures the active Chrome tab at random intervals (5-10 min).
 * Uses chrome.storage.local with unlimitedStorage for screenshot persistence.
 */

'use strict';

const ALARM_NAME = 'tt-capture';
const MIN_MINUTES = 5;
const MAX_MINUTES = 10;
const MAX_SCREENSHOTS = 200; // Safety cap to prevent unbounded growth

// ═══════════════════════════════════════════════════════════
// SCREENSHOT CAPTURE
// ═══════════════════════════════════════════════════════════

async function takeScreenshot() {
  try {
    // Get the last focused window (ensures we capture even if popup triggered this)
    const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
    const focusedWindow = windows.find(w => w.focused) || windows[0];

    if (!focusedWindow) {
      console.warn('[TT] No browser window available');
      return;
    }

    // Capture visible tab in the focused window
    let dataUrl;
    try {
      dataUrl = await chrome.tabs.captureVisibleTab(focusedWindow.id, {
        format: 'jpeg',
        quality: 75 // Balance between quality and storage
      });
    } catch (e) {
      // Window might be minimized or a special page (chrome://, devtools)
      console.warn('[TT] Capture failed for window', focusedWindow.id, ':', e.message);
      return;
    }

    if (!dataUrl) return;

    // Get active tab info for metadata
    const [tab] = await chrome.tabs.query({ active: true, windowId: focusedWindow.id });
    const title = tab?.title || '';
    const url = tab?.url || '';

    // Skip chrome:// and extension pages (nothing useful to capture)
    if (url.startsWith('chrome://') || url.startsWith('chrome-extension://')) {
      console.log('[TT] Skipped internal page:', url);
      return;
    }

    const timestamp = Date.now();
    const entry = { id: `ss-${timestamp}`, dataUrl, timestamp, title, url };

    // Store screenshot
    const { screenshots = [] } = await chrome.storage.local.get('screenshots');

    // Cap screenshots to prevent unbounded growth
    if (screenshots.length >= MAX_SCREENSHOTS) {
      screenshots.shift(); // Remove oldest
    }

    screenshots.push(entry);
    await chrome.storage.local.set({ screenshots, latestScreenshot: entry });

    console.log(`[TT] #${screenshots.length} captured: ${title.substring(0, 40)}`);
  } catch (e) {
    console.error('[TT] takeScreenshot error:', e.message);
  }
}

// ═══════════════════════════════════════════════════════════
// SCHEDULING
// ═══════════════════════════════════════════════════════════

function getRandomMinutes() {
  return MIN_MINUTES + Math.random() * (MAX_MINUTES - MIN_MINUTES);
}

function scheduleNext() {
  const minutes = getRandomMinutes();
  chrome.alarms.create(ALARM_NAME, { delayInMinutes: minutes });
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_NAME) return;

  const { isTracking } = await chrome.storage.local.get('isTracking');
  if (!isTracking) return;

  await takeScreenshot();
  scheduleNext();
});

// ═══════════════════════════════════════════════════════════
// SESSION MANAGEMENT
// ═══════════════════════════════════════════════════════════

async function startSession() {
  const { isTracking } = await chrome.storage.local.get('isTracking');
  if (isTracking) return { started: false, reason: 'already_tracking' };

  await chrome.storage.local.set({
    isTracking: true,
    startTime: Date.now(),
    endTime: null,
    screenshots: [],
    latestScreenshot: null
  });

  // Take first screenshot immediately
  await takeScreenshot();
  scheduleNext();

  return { started: true };
}

async function stopSession() {
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.storage.local.set({
    isTracking: false,
    endTime: Date.now()
  });
}

async function clearSession() {
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.storage.local.remove([
    'isTracking', 'startTime', 'endTime', 'screenshots', 'latestScreenshot'
  ]);
}

// ═══════════════════════════════════════════════════════════
// MESSAGES FROM POPUP
// ═══════════════════════════════════════════════════════════

chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
  switch (msg.action) {
    case 'start':
      startSession().then(respond);
      return true;

    case 'stop':
      stopSession().then(() => respond({ ok: true }));
      return true;

    case 'getState':
      chrome.storage.local.get(
        ['isTracking', 'startTime', 'endTime', 'screenshots', 'latestScreenshot'],
        respond
      );
      return true;

    case 'clear':
      clearSession().then(() => respond({ ok: true }));
      return true;
  }
});

// ═══════════════════════════════════════════════════════════
// SESSION RESTORE
// ═══════════════════════════════════════════════════════════

async function restoreIfNeeded() {
  const { isTracking } = await chrome.storage.local.get('isTracking');
  if (isTracking) {
    // Check if alarm already exists
    const existing = await chrome.alarms.get(ALARM_NAME);
    if (!existing) {
      scheduleNext();
    }
  }
}

chrome.runtime.onStartup.addListener(restoreIfNeeded);
chrome.runtime.onInstalled.addListener(restoreIfNeeded);
