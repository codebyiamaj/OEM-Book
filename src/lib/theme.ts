export type ThemeMode = 'light' | 'dark' | 'auto';

const STORAGE_KEY = 'oem_roster_theme';

export function readStoredTheme(): ThemeMode {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'auto') {
      return val;
    }
  } catch {
    // Ignore storage read issues
  }
  return 'auto';
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage write issues
  }
}

export function applyThemeMode(mode: ThemeMode): 'light' | 'dark' {
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const resolved: 'light' | 'dark' =
    mode === 'auto' ? (prefersDark ? 'dark' : 'light') : mode;

  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }
  return resolved;
}
