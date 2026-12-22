import React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Mail, Presentation } from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";

export default function NotFound() {
  return (
    <div className="min-h-[85dvh] flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full rounded-3xl border border-zinc-800 bg-[#0d0e11] text-zinc-100 p-8 sm:p-10 text-center space-y-6 shadow-2xl">
        <div className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04]">
          <QuadillarLogo size={54} mode="draw" className="text-white" />
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-emerald-400">
            404 • COORDINATE NOT FOUND
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            This drawing sheet doesn't exist.
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            The route you requested has moved, expired, or sits outside your active workspace scope.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Link
            href="/sandbox"
            className="inline-flex items-center gap-1.5 rounded-full bg-white text-zinc-950 hover:bg-zinc-200 px-5 py-2.5 text-xs font-semibold transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Flagship Home
          </Link>
          <Link
            href="/sandbox/workspace"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-medium text-white transition"
          >
            Live Demo <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/deck"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-medium text-white transition"
          >
            <Presentation className="h-3.5 w-3.5" /> Pitch Deck
          </Link>
        </div>

        <div className="pt-4 border-t border-white/10 text-[11px] font-mono text-zinc-500">
          Need assistance?{" "}
          <a
            href={supportMailto("Quadillar LiveView 404 / Route Inquiry")}
            className="inline-flex items-center gap-1 text-zinc-300 hover:text-white underline underline-offset-4"
          >
            <Mail className="h-3 w-3" /> {SUPPORT_EMAIL}
          </a>
        </div>
      </div>
    </div>
  );
}
