"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Maximize2, Minimize2, Moon, Sun } from "lucide-react";

export type UiTheme = "dark" | "light";

interface UiSurfaceContextValue {
  theme: UiTheme;
  toggleTheme: () => void;
  setTheme: (next: UiTheme) => void;
  isFullscreen: boolean;
  toggleFullscreen: () => Promise<void>;
}

const THEME_STORAGE_KEY = "ql_ui_surface_theme";

const UiSurfaceContext = createContext<UiSurfaceContextValue>({
  theme: "dark",
  toggleTheme: () => {},
  setTheme: () => {},
  isFullscreen: false,
  toggleFullscreen: async () => {},
});

export function UiThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<UiTheme>("dark");
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "light" || saved === "dark") {
        setThemeState(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.toggle("ql-theme-light", theme === "light");
    root.classList.toggle("dark", theme === "dark");
    root.removeAttribute("data-theme");
  }, [theme]);

  const setTheme = useCallback((next: UiTheme) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: UiTheme = prev === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };

    try {
      const activeEl = document.fullscreenElement || doc.webkitFullscreenElement;
      if (!activeEl) {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      // Ignore browser permission/gesture rejections
    }
  }, []);

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        void toggleFullscreen();
      }
    };

    document.addEventListener("fullscreenchange", syncFs);
    document.addEventListener("webkitfullscreenchange", syncFs as EventListener);
    window.addEventListener("keydown", onKeyDown);
    syncFs();

    return () => {
      document.removeEventListener("fullscreenchange", syncFs);
      document.removeEventListener("webkitfullscreenchange", syncFs as EventListener);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [toggleFullscreen]);

  return (
    <UiSurfaceContext.Provider
      value={{ theme, toggleTheme, setTheme, isFullscreen, toggleFullscreen }}
    >
      {children}
    </UiSurfaceContext.Provider>
  );
}

export function useUiTheme() {
  return useContext(UiSurfaceContext);
}

export function WorkspaceControls({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const { theme, toggleTheme, isFullscreen, toggleFullscreen } = useUiTheme();

  return (
    <div className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}>
      <button
        type="button"
        onClick={toggleTheme}
        title={theme === "dark" ? "Switch to Daylight Light Mode" : "Switch to Matte Dark Mode"}
        aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
        className={`inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/80 hover:bg-zinc-800 text-zinc-200 transition cursor-pointer ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs"
        }`}
      >
        {theme === "dark" ? (
          <>
            <Sun className="h-3.5 w-3.5 text-amber-300" />
            {!compact && <span className="hidden sm:inline font-mono">Light</span>}
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5 text-sky-400" />
            {!compact && <span className="hidden sm:inline font-mono">Dark</span>}
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => void toggleFullscreen()}
        title={isFullscreen ? "Exit Fullscreen (Esc or Shift+F)" : "Fullscreen Operation Mode (Shift+F)"}
        aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
        className={`inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/80 hover:bg-zinc-800 text-zinc-200 transition cursor-pointer ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs"
        }`}
      >
        {isFullscreen ? (
          <>
            <Minimize2 className="h-3.5 w-3.5 text-emerald-400" />
            {!compact && <span className="hidden sm:inline font-mono">Exit</span>}
          </>
        ) : (
          <>
            <Maximize2 className="h-3.5 w-3.5 text-zinc-300" />
            {!compact && <span className="hidden sm:inline font-mono">Shift+F</span>}
          </>
        )}
      </button>
    </div>
  );
}

export default WorkspaceControls;
