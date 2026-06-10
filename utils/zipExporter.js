/**
 * ZIP export utility for session data.
 */
const ZipExporter = {
  async downloadSession({ startTime, endTime, screenshots }) {
    if (!screenshots || !screenshots.length) {
      throw new Error('No screenshots to export');
    }

    const zip = new JSZip();
    const folder = zip.folder('session');

    // Add each screenshot
    for (let i = 0; i < screenshots.length; i++) {
      const ss = screenshots[i];
      const base64 = ss.dataUrl.split(',')[1];
      const ext = ss.dataUrl.includes('image/png') ? 'png' : 'jpg';
      const name = `screenshot-${String(i + 1).padStart(3, '0')}.${ext}`;
      folder.file(name, base64, { base64: true });
    }

    // Add session summary
    const duration = (endTime || Date.now()) - startTime;
    const summary = {
      startTime: new Date(startTime).toISOString(),
      endTime: new Date(endTime || Date.now()).toISOString(),
      duration: Timer.formatDuration(duration),
      durationMs: duration,
      totalScreenshots: screenshots.length,
      captures: screenshots.map((ss, i) => ({
        file: `screenshot-${String(i + 1).padStart(3, '0')}.${ss.dataUrl.includes('image/png') ? 'png' : 'jpg'}`,
        capturedAt: new Date(ss.timestamp).toISOString(),
        title: ss.title || '',
        url: ss.url || ''
      }))
    };
    folder.file('session-summary.json', JSON.stringify(summary, null, 2));

    // Generate ZIP
    const blob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });

    // Download
    const url = URL.createObjectURL(blob);
    const filename = `time-tracker-${new Date().toISOString().slice(0, 10)}.zip`;

    await chrome.downloads.download({ url, filename, saveAs: true });
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
};

if (typeof window !== 'undefined') window.ZipExporter = ZipExporter;
