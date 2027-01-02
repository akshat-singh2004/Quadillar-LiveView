"use client";

import { useEffect, useState, type ReactNode } from "react";

export function MobileSafeSpatialGate({
  title = "3D Spatial Viewport",
  subtitle = "Mobile low-bandwidth guard — tap below to download WebGL",
  children,
}: {
  title?: string;
  subtitle?: string;
  statusMap?: Record<string, string>;
  activeViolationsCount?: number;
  children: ReactNode;
}) {
  const [isMobile, setIsMobile] = useState<boolean | null>(null);
  const [force3DOnMobile, setForce3DOnMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  if (isMobile === false || force3DOnMobile) {
    return <>{children}</>;
  }

  if (isMobile === null) {
    return (
      <div className="min-h-[210px] md:min-h-[100dvh] rounded-xl bg-zinc-950 p-6 text-xs font-mono text-zinc-400">
        Detecting viewport…
      </div>
    );
  }

  return (
    <div className="p-3 space-y-3 min-h-[210px]">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-4 space-y-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-sky-400">
            Mobile Spatial Guard • Zero WebGL Loaded
          </div>
          <h1 className="mt-0.5 text-lg font-bold text-white">{title}</h1>
          <p className="text-xs text-zinc-400">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setForce3DOnMobile(true)}
          className="w-full min-h-[48px] rounded-lg bg-zinc-100 active:bg-zinc-300 text-zinc-950 font-semibold text-sm cursor-pointer"
        >
          Load Full 3D WebGL Canvas
        </button>
      </div>
    </div>
  );
}
