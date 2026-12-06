const STORAGE_KEY = 'oficina3d_browser_stats_v1';

export interface BrowserStatsMap {
  clicks: Record<string, number>;
  searches: Record<string, number>;
}

export function loadBrowserStats(): BrowserStatsMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { clicks: {}, searches: {} };
    }
    const parsed = JSON.parse(raw) as Partial<BrowserStatsMap>;
    return {
      clicks: parsed.clicks && typeof parsed.clicks === 'object' ? parsed.clicks : {},
      searches: parsed.searches && typeof parsed.searches === 'object' ? parsed.searches : {},
    };
  } catch {
    return { clicks: {}, searches: {} };
  }
}

export function saveBrowserStats(stats: BrowserStatsMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota issues gracefully
  }
}
