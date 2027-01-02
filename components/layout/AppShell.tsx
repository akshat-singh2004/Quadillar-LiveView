"use client";

import React, { ReactNode, Suspense, Component, ErrorInfo } from "react";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";
import { usePathname } from "next/navigation";
import { SidebarProvider } from "@/context/SidebarContext";
import { UnifiedHeader } from "@/components/layout/UnifiedHeader";
import { OfflineSyncBanner } from "@/components/layout/OfflineSyncBanner";
import { Sidebar } from "@/components/layout/Sidebar";
import dynamic from "next/dynamic";

const QuadmaxOperationsAssistant = dynamic(
  () => import("@/components/quadmax/QuadmaxOperationsAssistant"),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="hidden lg:block w-12 shrink-0 border-l border-zinc-800/90 bg-[#09090B]"
      />
    ),
  }
);
import { AlertCircle, RefreshCw } from "lucide-react";

interface AppShellProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class PageLevelErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[LiveView Shell Error Boundary]:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] w-full items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400">
                <AlertCircle className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">View failed to load</h3>
                <p className="text-xs text-zinc-400">Navigation and project state are intact.</p>
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 font-mono text-xs text-red-300 overflow-x-auto">
              {this.state.error?.message || "Unexpected rendering error"}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload view
              </button>
              <a
                href={supportMailto("Quadillar LiveView View Error")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-3.5 py-2 text-xs font-mono text-zinc-200 transition"
              >
                Contact {SUPPORT_EMAIL}
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function PageSuspenseFallback() {
  return (
    <div className="flex min-h-[55vh] w-full items-center justify-center p-6">
      <div className="flex items-center gap-2.5 text-xs text-zinc-400">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-700 border-t-zinc-200" />
        <span>Loading view…</span>
      </div>
    </div>
  );
}

function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";

  const isAuthOrOnboarding =
    pathname.includes("/onboarding") ||
    pathname.includes("/auth") ||
    pathname.includes("/login") ||
    pathname.includes("/sign-in");

  if (isAuthOrOnboarding) {
    return (
      <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col w-full antialiased">
        <main className="flex-1 w-full relative">
          <PageLevelErrorBoundary>
            <Suspense fallback={<PageSuspenseFallback />}>{children}</Suspense>
          </PageLevelErrorBoundary>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-[#09090B] text-zinc-100 overflow-x-clip antialiased">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <UnifiedHeader />
        <OfflineSyncBanner />
        <main className="flex-1 min-w-0 w-full relative pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0">
          <PageLevelErrorBoundary>
            <Suspense fallback={<PageSuspenseFallback />}>{children}</Suspense>
          </PageLevelErrorBoundary>
        </main>
      </div>
      <QuadmaxOperationsAssistant mode="docked" />
    </div>
  );
}

export function AppShell({ children }: AppShellProps) {
  return (
    <SidebarProvider>
      <AppShellInner>{children}</AppShellInner>
    </SidebarProvider>
  );
}

export default AppShell;
