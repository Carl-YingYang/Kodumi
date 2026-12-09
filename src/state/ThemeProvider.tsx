import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";
import { useColorScheme } from "react-native";

import {
    DARK_COLORS,
    LIGHT_COLORS,
    type Palette,
    type ThemeMode,
} from "@/constants/theme";
import { getAppearanceMode, saveAppearanceMode } from "@/database/repository";
import { ensureDbAsync } from "@/database/database";

interface ThemeContextValue {
  /** Persisted preference: 'light', 'dark' or 'system'. */
  mode: ThemeMode;
  /** Actively rendered palette after resolving 'system' against the OS. */
  resolved: "light" | "dark";
  /** Active semantic palette for styling (use this, never the static COLORS). */
  colors: Palette;
  isDark: boolean;
  /** Persists the preference and re-renders the whole themed tree. */
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Owns the light/dark appearance: persisted preference in the settings table
 * (key `appearance_mode`, no schema change), 'system' follows the OS via
 * useColorScheme. Every themed component reads the active palette through
 * useThemeColors(), so a mode switch re-renders the entire app.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");

  // Load the persisted preference once. The database opens lazily and the
  // provider must never crash the UI over a storage failure, so any error
  // simply keeps the 'system' default.
  useEffect(() => {
    let alive = true;
    // ensureDbAsync first: on web the SQLite worker may still be booting when
    // this effect runs; awaiting the open keeps the saved mode authoritative.
    ensureDbAsync()
      .then(() => getAppearanceMode())
      .then((saved) => {
        if (alive) setModeState(saved);
      })
      .catch(() => {
        // Keep the default mode; storage stays optional for theming.
      });
    return () => {
      alive = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    saveAppearanceMode(next).catch(() => {
      // The UI still switches; only persistence failed.
    });
  }, []);

  const resolved: "light" | "dark" =
    mode === "system" ? (systemScheme === "dark" ? "dark" : "light") : mode;
  const colors = resolved === "dark" ? DARK_COLORS : LIGHT_COLORS;

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolved, colors, isDark: resolved === "dark", setMode }),
    [mode, resolved, colors, setMode],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}

/** Convenience hook for styling: just the active palette. */
export function useThemeColors(): Palette {
  return useTheme().colors;
}
