import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { THEME_STORAGE_KEY, type ThemeMode } from '../theme';

type Resolved = 'light' | 'dark';

interface ThemeContextValue {
  /** Persisted preference: 'light', 'dark' or 'system'. */
  mode: ThemeMode;
  /** Actively rendered palette after resolving 'system' against the OS. */
  resolved: Resolved;
  isDark: boolean;
  /** Persists the preference and re-renders the themed tree. */
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredMode(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
  } catch {
    return 'system';
  }
}

function resolveMode(mode: ThemeMode): Resolved {
  if (mode !== 'system') return mode;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyToDocument(resolved: Resolved): void {
  document.documentElement.dataset.theme = resolved;
}

/**
 * Web equivalent of the Student App ThemeProvider: light / dark / system
 * preference persisted locally (the app persists it in its settings table;
 * the dashboard uses localStorage), with the resolved palette applied through
 * the `data-theme` attribute on <html>. styles.css holds the two palettes.
 */
export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readStoredMode);
  const [resolved, setResolved] = useState<Resolved>(() => resolveMode(readStoredMode()));

  useEffect(() => {
    applyToDocument(resolveMode(mode));
    setResolved(resolveMode(mode));
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // The UI still switches; only persistence failed.
    }
    if (mode !== 'system') return;

    // Follow the OS while 'system' is selected (same behaviour as the app).
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      applyToDocument(resolveMode('system'));
      setResolved(resolveMode('system'));
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => setModeState(next), []);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolved, isDark: resolved === 'dark', setMode }),
    [mode, resolved, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeMode(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemeMode must be used inside ThemeModeProvider');
  return ctx;
}
