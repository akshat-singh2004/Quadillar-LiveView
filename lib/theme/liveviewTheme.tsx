"use client";

import React, { createContext, useCallback, useContext, useEffect } from "react";
import { useUiTheme } from "@/components/brand/WorkspaceControls";

export type LiveviewThemeMode = "obsidian-dark" | "claude-light";

interface LiveviewThemeContextValue {
  theme: LiveviewThemeMode;
  isLight: boolean;
  setThemeMode: (mode: LiveviewThemeMode) => void;
  toggleTheme: () => void;
}

const LiveviewThemeContext = createContext<LiveviewThemeContextValue>({
  theme: "obsidian-dark",
  isLight: false,
  setThemeMode: () => {},
  toggleTheme: () => {},
});

export function LiveviewThemeProvider({ children }: { children: React.ReactNode }) {
  const { theme: uiTheme, setTheme: setUiTheme, toggleTheme: toggleUiTheme } = useUiTheme();
  const mode: LiveviewThemeMode = uiTheme === "light" ? "claude-light" : "obsidian-dark";

  useEffect(() => {
    if (typeof document === "undefined") return;
    // Clear any stale inline colorScheme so CSS light/dark rules win cleanly
    document.documentElement.style.removeProperty("color-scheme");
    window.dispatchEvent(new CustomEvent("liveview-theme-change", { detail: mode }));
  }, [mode]);

  const setThemeMode = useCallback(
    (next: LiveviewThemeMode) => {
      setUiTheme(next === "claude-light" ? "light" : "dark");
    },
    [setUiTheme]
  );

  const toggleTheme = useCallback(() => {
    toggleUiTheme();
  }, [toggleUiTheme]);

  return (
    <LiveviewThemeContext.Provider
      value={{
        theme: mode,
        isLight: mode === "claude-light",
        setThemeMode,
        toggleTheme,
      }}
    >
      {children}
    </LiveviewThemeContext.Provider>
  );
}

export function useLiveviewTheme() {
  return useContext(LiveviewThemeContext);
}
