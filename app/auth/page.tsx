"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

export default function LegacyAuthRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const qs = typeof window !== "undefined" ? window.location.search : "";
    router.replace(`/login${qs}`);
  }, [router]);

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-black/[0.08] bg-white p-6 text-center space-y-4 shadow-xs">
        <div className="h-5 w-5 mx-auto animate-spin rounded-full border-2 border-black/15 border-t-black" />
        <div className="space-y-1">
          <h1 className="text-sm font-semibold">Redirecting to Sign In</h1>
          <p className="text-xs text-black/60">
            Continuing to the unified Quadillar LiveView authentication gateway.
          </p>
        </div>
        <Link
          href="/login"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D1D1F] hover:bg-black px-4 py-2.5 text-xs font-semibold text-white transition"
        >
          <span>Continue to Sign In</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
