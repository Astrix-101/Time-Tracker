# Time Tracker — Chrome Extension

Track working time and automatically capture Chrome tab screenshots at random intervals. Export everything as a ZIP.

## Install from Source

1. Open `chrome://extensions/`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked** → select this folder

## How It Works

- Click **Start Tracking** → timer begins, first screenshot taken immediately
- Every 5–10 minutes (randomized), the active Chrome tab is captured
- Latest screenshot shown in the popup
- Click **Stop Tracking** → session ends
- Click **Download Session** → ZIP with all screenshots + JSON summary

## What's Captured

- The currently visible Chrome tab (not the full screen)
- Internal pages (`chrome://`, extension pages) are automatically skipped
- Screenshots stored as JPEG (75% quality) for space efficiency
- Max 200 screenshots per session (oldest dropped if exceeded)

## Permissions

| Permission | Reason |
|-----------|--------|
| `storage` + `unlimitedStorage` | Store screenshots locally during session |
| `tabs` | Get active tab info and capture it |
| `activeTab` | Access to capture the current tab |
| `downloads` | Export ZIP to user's machine |
| `alarms` | Schedule captures at random intervals |

## Privacy

- **No data leaves your machine** — everything stored in local Chrome storage
- **No network requests** — no analytics, no telemetry, no server
- **No background activity when not tracking** — alarms only run during a session
- Screenshots are cleared when you start a new session

## Files

```
├── manifest.json
├── popup.html
├── background/service-worker.js
├── popup/popup.js
├── styles/popup.css
├── utils/timer.js
├── utils/zipExporter.js
├── lib/jszip.min.js
└── icons/icon{16,48,128}.png
```
