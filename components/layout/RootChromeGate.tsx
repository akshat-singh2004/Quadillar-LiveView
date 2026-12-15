"use client";

import React from "react";
import { usePathname } from "next/navigation";
import LiveviewThemeQuickToggle from "@/components/LiveviewThemeQuickToggle";
import { LiveviewThemeProvider } from "@/lib/theme/liveviewTheme";
import { RoleProvider } from "@/context/RoleContext";
import { AppShell } from "@/components/layout/AppShell";
import { GovernorProvider } from "@/context/GovernorContext";
import { SwRegistrar } from "@/components/offline/SwRegistrar";
import { GovernorAlertListener } from "@/components/governor/GovernorAlertListener";
import { GovernorGlobalBar } from "@/components/governor/GovernorGlobalBar";
import MobileFieldDock from "@/components/layout/MobileFieldDock";
import { LazyCommandPalette, LazyQuadmaxWidgets } from "@/components/layout/LazyProWidgets";
import { QuadillarWatermark } from "@/components/brand/QuadillarWatermark";
import { SandboxBanner } from "@/components/sandbox/SandboxBanner";

const CLEAN_OS_ROUTES = ["/login", "/projects", "/", "/v2", "/auth"];
const DARK_SHOWCASE_ROUTES = ["/deck", "/manual", "/changelog", "/sandbox"];

export default function RootChromeGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";

  const isDarkShowcaseRoute = DARK_SHOWCASE_ROUTES.some(
    (r) => pathname === r || pathname.startsWith(`${r}/`)
  );

  if (isDarkShowcaseRoute) {
    return (
      <div className="dark min-h-screen bg-[#09090B] text-zinc-100 antialiased">
        <SwRegistrar />
        <SandboxBanner />
        {children}
        <QuadillarWatermark theme="dark" />
      </div>
    );
  }

  const isBareCleanRoute =
    CLEAN_OS_ROUTES.includes(pathname) || pathname.startsWith("/verify/");

  if (isBareCleanRoute) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased">
        <SwRegistrar />
        <SandboxBanner />
        {children}
        <QuadillarWatermark theme="light" />
      </div>
    );
  }

  return (
    <div className="dark min-h-screen bg-zinc-950 text-zinc-100 antialiased">
      <LiveviewThemeProvider>
        <LiveviewThemeQuickToggle />
        <RoleProvider>
          <GovernorProvider>
            <SwRegistrar />
        <SandboxBanner />
            <GovernorAlertListener />
            <LazyCommandPalette />
            <GovernorGlobalBar />
            <div className="pb-24 lg:pb-0">
              <AppShell>{children}</AppShell>
            </div>
            <MobileFieldDock />
            <LazyQuadmaxWidgets />
            <QuadillarWatermark theme="dark" />
          </GovernorProvider>
        </RoleProvider>
      </LiveviewThemeProvider>
    </div>
  );
}
