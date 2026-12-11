"use client";

import React from "react";
import { usePathname } from "next/navigation";
import QuadmaxKernelFloatingWidget from "@/components/QuadmaxKernelFloatingWidget";
import QuadmaxAutonomousOperator from "@/components/QuadmaxAutonomousOperator";
import LiveviewThemeQuickToggle from "@/components/LiveviewThemeQuickToggle";
import { LiveviewThemeProvider } from "@/lib/theme/liveviewTheme";
import { RoleProvider } from "@/context/RoleContext";
import { AppShell } from "@/components/layout/AppShell";
import { GovernorProvider } from "@/context/GovernorContext";
import { SwRegistrar } from "@/components/offline/SwRegistrar";
import { GovernorAlertListener } from "@/components/governor/GovernorAlertListener";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { GovernorGlobalBar } from "@/components/governor/GovernorGlobalBar";
import MobileFieldDock from "@/components/layout/MobileFieldDock";

const CLEAN_OS_ROUTES = ["/login", "/projects", "/", "/v2", "/auth"];

export default function RootChromeGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";

  const isBareCleanRoute =
    CLEAN_OS_ROUTES.includes(pathname) || pathname.startsWith("/verify/");

  // Zero sidebar, zero top tabs, zero floating widgets on Auth, Project Hub, Verification, and Universal OS
  if (isBareCleanRoute) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased">
        <SwRegistrar />
        {children}
      </div>
    );
  }

  // Deep Pro Engineering Console routes (/console, /site/digital-twin, /quality/*, /finance/*, etc.)
  return (
    <div className="dark min-h-screen bg-zinc-950 text-zinc-100 antialiased">
      <LiveviewThemeProvider>
        <LiveviewThemeQuickToggle />
        <RoleProvider>
          <GovernorProvider>
            <SwRegistrar />
            <GovernorAlertListener />
            <CommandPalette />
            <GovernorGlobalBar />
            <div className="pb-24 lg:pb-0">
              <AppShell>{children}</AppShell>
            </div>
            <MobileFieldDock />
            <QuadmaxAutonomousOperator />
            <QuadmaxKernelFloatingWidget />
          </GovernorProvider>
        </RoleProvider>
      </LiveviewThemeProvider>
    </div>
  );
}
