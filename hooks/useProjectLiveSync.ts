"use client";

import { useEffect, useRef, useState } from "react";
import { hasSupabaseConfig, supabase } from "@/lib/supabaseClient";

export type LiveSyncStatus = "LIVE" | "CONNECTING" | "OFFLINE";

export function useProjectLiveSync(
  pulseTopic: string | null | undefined,
  onPulse: () => void | Promise<void>
): { status: LiveSyncStatus; lastPulseAt: string | null; pulseCount: number } {
  const [status, setStatus] = useState<LiveSyncStatus>(
    pulseTopic && hasSupabaseConfig ? "CONNECTING" : "OFFLINE"
  );
  const [lastPulseAt, setLastPulseAt] = useState<string | null>(null);
  const [pulseCount, setPulseCount] = useState<number>(0);

  const onPulseRef = useRef(onPulse);
  useEffect(() => {
    onPulseRef.current = onPulse;
  }, [onPulse]);
  useEffect(() => {
    if (!pulseTopic || !hasSupabaseConfig) {
      setStatus("OFFLINE");
      return;
    }

    setStatus("CONNECTING");
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const channel = supabase
      .channel(pulseTopic)
      .on("broadcast", { event: "ledger_pulse" }, () => {
        setLastPulseAt(new Date().toISOString());
        setPulseCount((c) => c + 1);
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          void onPulseRef.current();
        }, 250);
      })
      .subscribe((subState) => {
        if (subState === "SUBSCRIBED") setStatus("LIVE");
        else if (subState === "CHANNEL_ERROR" || subState === "TIMED_OUT" || subState === "CLOSED") {
          setStatus("OFFLINE");
        }
      });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      void supabase.removeChannel(channel);
    };
  }, [pulseTopic]);

  return { status, lastPulseAt, pulseCount };
}
