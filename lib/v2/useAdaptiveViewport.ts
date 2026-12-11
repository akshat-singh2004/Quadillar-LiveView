"use client";

import { useEffect, useState } from "react";

export type ViewportTier = "MICRO" | "MOBILE" | "TABLET" | "DESKTOP";

export interface AdaptiveViewportState {
  width: number;
  height: number;
  tier: ViewportTier;
  isTouch: boolean;
  isShortFlex: boolean;
  hydrated: boolean;
}

function classifyWidth(w: number): ViewportTier {
  if (w < 340) return "MICRO";
  if (w < 768) return "MOBILE";
  if (w < 1200) return "TABLET";
  return "DESKTOP";
}

export function useAdaptiveViewport(): AdaptiveViewportState {
  const [state, setState] = useState<AdaptiveViewportState>({
    width: 1280,
    height: 800,
    tier: "DESKTOP",
    isTouch: false,
    isShortFlex: false,
    hydrated: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const measure = () => {
      const vv = window.visualViewport;
      const w = Math.round(vv?.width || window.innerWidth);
      const h = Math.round(vv?.height || window.innerHeight);
      const isTouch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      const isShortFlex = h > 0 && h < 540 && w >= 320;
      setState({
        width: w,
        height: h,
        tier: classifyWidth(w),
        isTouch,
        isShortFlex,
        hydrated: true,
      });
    };

    measure();
    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("orientationchange", measure, { passive: true });
    window.visualViewport?.addEventListener("resize", measure, { passive: true });

    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, []);

  return state;
}
