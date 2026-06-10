/**
 * Popup UI — Time Tracker
 * Production-ready, no external dependencies beyond JSZip.
 */
(function () {
  'use strict';

  let state = {
    isTracking: false,
    startTime: null,
    endTime: null,
    screenshots: [],
    latestScreenshot: null
  };
  let timerInterval = null;

  // ─── State ───────────────────────────────────────────────

  function loadState() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: 'getState' }, (res) => {
        if (chrome.runtime.lastError || !res) { resolve(); return; }
        state.isTracking = res.isTracking || false;
        state.startTime = res.startTime || null;
        state.endTime = res.endTime || null;
        state.screenshots = res.screenshots || [];
        state.latestScreenshot = res.latestScreenshot || null;
        resolve();
      });
    });
  }

  // ─── Timer ───────────────────────────────────────────────

  function startTimer() {
    stopTimer();
    updateTimer();
    timerInterval = setInterval(updateTimer, 1000);
  }

  function stopTimer() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }

  function updateTimer() {
    const el = document.getElementById('timer');
    if (!el) return;
    if (state.isTracking && state.startTime) {
      el.textContent = formatTime(Date.now() - state.startTime);
      el.className = 'timer active';
    } else if (state.endTime && state.startTime) {
      el.textContent = formatTime(state.endTime - state.startTime);
      el.className = 'timer';
    } else {
      el.textContent = '00:00:00';
      el.className = 'timer';
    }
  }

  function formatTime(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${pad(h)}:${pad(m)}:${pad(sec)}`;
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  // ─── Actions ─────────────────────────────────────────────

  function handleStart() {
    const btn = document.getElementById('btn-start');
    if (btn) { btn.disabled = true; btn.textContent = 'Starting...'; }
    chrome.runtime.sendMessage({ action: 'start' }, () => {
      loadState().then(() => { render(); startTimer(); });
    });
  }

  function handleStop() {
    const btn = document.getElementById('btn-stop');
    if (btn) btn.disabled = true;
    chrome.runtime.sendMessage({ action: 'stop' }, () => {
      stopTimer();
      loadState().then(render);
    });
  }

  function handleNewSession() {
    chrome.runtime.sendMessage({ action: 'clear' }, () => {
      state = { isTracking: false, startTime: null, endTime: null, screenshots: [], latestScreenshot: null };
      render();
    });
  }

  async function handleDownload() {
    if (!state.screenshots || !state.screenshots.length) return;

    const btn = document.getElementById('btn-dl');
    if (btn) { btn.disabled = true; btn.textContent = 'Preparing ZIP...'; }

    try {
      await ZipExporter.downloadSession({
        startTime: state.startTime,
        endTime: state.endTime || Date.now(),
        screenshots: state.screenshots
      });
    } catch (e) {
      console.error('Download failed:', e);
      showToast('Download failed: ' + e.message);
    }

    if (btn) { btn.disabled = false; btn.textContent = '↓ Download Session'; }
  }

  // ─── Toast ───────────────────────────────────────────────

  function showToast(msg) {
    let t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 3000);
  }

  // ─── Render ──────────────────────────────────────────────

  function render() {
    const app = document.getElementById('app');
    app.innerHTML = [
      renderHeader(),
      renderTimer(),
      renderPreview(),
      renderControls(),
      renderFooter()
    ].join('');
    bindEvents();
    updateTimer();
  }

  function renderHeader() {
    const badge = state.isTracking
      ? '<span class="badge"><span class="dot"></span>Recording</span>'
      : '';
    return `
      <div class="header">
        <div class="header-left">
          <svg class="logo" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/>
            <path d="M12 7v5l3.5 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <span class="title">Time Tracker</span>
        </div>
        ${badge}
      </div>`;
  }

  function renderTimer() {
    const label = state.isTracking
      ? 'Capturing active tab every 5–10 min'
      : state.endTime ? 'Session ended' : 'Ready to start';
    return `
      <div class="timer-wrap">
        <div id="timer" class="timer">00:00:00</div>
        <div class="sub">${label}</div>
      </div>`;
  }

  function renderPreview() {
    if (state.latestScreenshot) {
      const count = state.screenshots.length;
      return `
        <div class="preview-wrap">
          <div class="preview-head">
            <span>Latest Capture</span>
            <span class="count">${count} total</span>
          </div>
          <div class="preview">
            <img src="${state.latestScreenshot.dataUrl}" alt="Latest screenshot" loading="lazy">
            <div class="time">${new Date(state.latestScreenshot.timestamp).toLocaleTimeString()}</div>
          </div>
          ${state.latestScreenshot.title ? `<div class="preview-title">${escapeHtml(state.latestScreenshot.title)}</div>` : ''}
        </div>`;
    }

    if (state.isTracking) {
      return `
        <div class="preview-wrap">
          <div class="preview-head"><span>Screenshots</span></div>
          <div class="placeholder">
            <svg viewBox="0 0 24 24" fill="none" width="28" height="28" style="color: var(--light)">
              <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" stroke-width="1.5"/>
              <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/>
              <path d="M6 16l3-3 2 2 4-5 3 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
            </svg>
            <span>Next capture in a few minutes...</span>
          </div>
        </div>`;
    }

    return '';
  }

  function renderControls() {
    if (state.isTracking) {
      return `
        <div class="btns">
          <button id="btn-stop" class="btn red">■ Stop Tracking</button>
          <button id="btn-dl" class="btn ghost" ${!state.screenshots.length ? 'disabled' : ''}>↓ Download</button>
        </div>`;
    }

    if (state.endTime && state.screenshots.length) {
      return `
        <div class="btns">
          <button id="btn-dl" class="btn primary">↓ Download Session</button>
          <button id="btn-new" class="btn ghost">New Session</button>
        </div>`;
    }

    return `
      <div class="btns">
        <button id="btn-start" class="btn primary large">▶ Start Tracking</button>
      </div>`;
  }

  function renderFooter() {
    if (!state.isTracking && !state.endTime) return '';
    const count = state.screenshots.length;
    const started = state.startTime ? new Date(state.startTime).toLocaleTimeString() : '';
    return `
      <div class="footer">
        <span>${count} screenshot${count !== 1 ? 's' : ''}</span>
        <span>${started ? 'Since ' + started : ''}</span>
      </div>`;
  }

  function bindEvents() {
    const $ = (id) => document.getElementById(id);
    $('btn-start')?.addEventListener('click', handleStart);
    $('btn-stop')?.addEventListener('click', handleStop);
    $('btn-dl')?.addEventListener('click', handleDownload);
    $('btn-new')?.addEventListener('click', handleNewSession);
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  // ─── Live Updates ────────────────────────────────────────

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    let needsRender = false;
    for (const key of Object.keys(state)) {
      if (changes[key] !== undefined) {
        state[key] = changes[key].newValue;
        needsRender = true;
      }
    }
    if (needsRender) {
      render();
      if (state.isTracking && !timerInterval) startTimer();
      if (!state.isTracking) stopTimer();
    }
  });

  // ─── Init ────────────────────────────────────────────────

  loadState().then(() => {
    render();
    if (state.isTracking) startTimer();
  });
})();
