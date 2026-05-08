'use client';

import { createContext, useContext, useMemo, useState, useCallback, type ReactNode } from 'react';
import {
  type MapTheme,
  DEFAULT_THEME,
  getPreset,
  customizeTheme,
  deserializeTheme,
} from './map-theme';

/* ─── Context value ─── */

interface MapThemeContextValue {
  theme: MapTheme;
  setTheme: (theme: MapTheme) => void;
  applyPreset: (presetId: string) => void;
  updateTheme: (overrides: Partial<MapTheme>) => void;

  // Convenience accessors (backward compat with old DisplaySettings consumers)
  showNodeIcons: boolean;
  setShowNodeIcons: (next: boolean) => void;
  toggleShowNodeIcons: () => void;
  colorfulBranches: boolean;
  setColorfulBranches: (next: boolean) => void;
  toggleColorfulBranches: () => void;
  filledNodes: boolean;
  setFilledNodes: (next: boolean) => void;
  toggleFilledNodes: () => void;
  showLeafDots: boolean;
  setShowLeafDots: (next: boolean) => void;
  toggleShowLeafDots: () => void;
}

const MapThemeContext = createContext<MapThemeContextValue | null>(null);

/* ─── Provider ─── */

interface MapThemeProviderProps {
  children: ReactNode;
  /** Initial theme loaded from react_flow_data._theme on the nexus document. */
  initialTheme?: unknown;
}

export function MapThemeProvider({ children, initialTheme }: MapThemeProviderProps) {
  const [theme, setThemeRaw] = useState<MapTheme>(() =>
    initialTheme ? deserializeTheme(initialTheme) : DEFAULT_THEME
  );

  const setTheme = useCallback((t: MapTheme) => {
    setThemeRaw(t);
  }, []);

  const applyPreset = useCallback((presetId: string) => {
    setThemeRaw(getPreset(presetId));
  }, []);

  const updateTheme = useCallback((overrides: Partial<MapTheme>) => {
    setThemeRaw((prev) => customizeTheme(prev, overrides));
  }, []);

  // ── Convenience setters (modify individual fields) ──

  const setShowNodeIcons = useCallback(
    (v: boolean) => setThemeRaw((prev) => ({ ...prev, showNodeIcons: v })),
    []
  );
  const setColorfulBranches = useCallback(
    (v: boolean) => setThemeRaw((prev) => ({ ...prev, colorfulBranches: v })),
    []
  );
  const setFilledNodes = useCallback(
    (v: boolean) => setThemeRaw((prev) => ({ ...prev, filledNodes: v })),
    []
  );
  const setShowLeafDots = useCallback(
    (v: boolean) => setThemeRaw((prev) => ({ ...prev, showLeafDots: v })),
    []
  );

  const value = useMemo<MapThemeContextValue>(
    () => ({
      theme,
      setTheme,
      applyPreset,
      updateTheme,
      showNodeIcons: theme.showNodeIcons,
      setShowNodeIcons,
      toggleShowNodeIcons: () => setShowNodeIcons(!theme.showNodeIcons),
      colorfulBranches: theme.colorfulBranches,
      setColorfulBranches,
      toggleColorfulBranches: () => setColorfulBranches(!theme.colorfulBranches),
      filledNodes: theme.filledNodes,
      setFilledNodes,
      toggleFilledNodes: () => setFilledNodes(!theme.filledNodes),
      showLeafDots: theme.showLeafDots,
      setShowLeafDots,
      toggleShowLeafDots: () => setShowLeafDots(!theme.showLeafDots),
    }),
    [theme, setTheme, applyPreset, updateTheme, setShowNodeIcons, setColorfulBranches, setFilledNodes, setShowLeafDots]
  );

  return <MapThemeContext.Provider value={value}>{children}</MapThemeContext.Provider>;
}

/* ─── Hooks ─── */

export function useMapTheme() {
  const ctx = useContext(MapThemeContext);
  if (!ctx) {
    throw new Error('useMapTheme must be used within MapThemeProvider');
  }
  return ctx;
}

/**
 * Backward-compatible alias for components that still import useDisplaySettings.
 * Returns the same context value shape.
 */
export function useDisplaySettings() {
  return useMapTheme();
}

/**
 * Backward-compatible alias for the provider.
 */
export const DisplaySettingsProvider = MapThemeProvider;
