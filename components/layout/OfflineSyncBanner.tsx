"use client";

import React, { useState, useEffect } from "react";
import { getPendingOfflineMutations, flushOfflineMutations } from "@/lib/offline/indexedDbQueue";

export function OfflineSyncBanner() {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);

  const refresh = async () => {
    try {
      const items = await getPendingOfflineMutations();
      setPending(items.length);
    } catch {
      setPending(0);
    }
  };

  useEffect(() => {
    setOnline(navigator.onLine);
    void refresh();

    const onOnline = () => {
      setOnline(true);
      void flushOfflineMutations().then(refresh);
    };

    const onOffline = () => setOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (online && pending === 0) return null;

  return (
    <div className="fixed bottom-18 lg:bottom-5 left-1/2 -translate-x-1/2 z-[60] rounded-full border border-zinc-800 bg-zinc-950/95 px-4 py-2 text-xs text-zinc-200 shadow-xl backdrop-blur-md flex items-center gap-2 max-w-[90vw]">
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${online ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
      <span className="truncate">
        {online ? `Syncing ${pending} offline changes…` : `Offline mode (${pending} queued)`}
      </span>
    </div>
  );
}

export default OfflineSyncBanner;
