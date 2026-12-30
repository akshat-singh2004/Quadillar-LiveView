"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LiveviewThemeProvider } from "@/lib/theme/liveviewTheme";
import { RoleProvider } from "@/context/RoleContext";
import { QuadmaxDrawerProvider } from "@/context/QuadmaxDrawerContext";
import { AppShell } from "@/components/layout/AppShell";
import { GovernorProvider } from "@/context/GovernorContext";
import { SwRegistrar } from "@/components/offline/SwRegistrar";
import MobileFieldDock from "@/components/layout/MobileFieldDock";
import { LazyCommandPalette, LazyQuadmaxWidgets } from "@/components/layout/LazyProWidgets";
import { SandboxBanner } from "@/components/sandbox/SandboxBanner";
import { AmbientRouteBackdrop } from "@/components/ambient/AmbientRouteBackdrop";
import { UiThemeProvider, useUiTheme } from "@/components/brand/WorkspaceControls";
import {
  QUADMAX_CONFIG_EVENT,
  readQuadmaxConfig,
} from "@/lib/quadmax/hardwarePreflight";

const CLEAN_OS_ROUTES = ["/login", "/projects", "/", "/v2", "/auth"];
const DARK_SHOWCASE_ROUTES = ["/deck", "/manual", "/changelog", "/sandbox", "/privacy", "/terms"];

function RootChromeContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { theme } = useUiTheme();
  const isLight = theme === "light";
  const [liteField, setLiteField] = useState(false);

  useEffect(() => {
    const sync = () => setLiteField(Boolean(readQuadmaxConfig().lowMemoryFieldMode));
    sync();
    window.addEventListener(QUADMAX_CONFIG_EVENT, sync);
    return () => window.removeEventListener(QUADMAX_CONFIG_EVENT, sync);
  }, []);

  const liteClass = liteField ? "ql-lite-field" : "";

  const isDarkShowcaseRoute = DARK_SHOWCASE_ROUTES.some(
    (r) => pathname === r || pathname.startsWith(`${r}/`)
  );

  if (isDarkShowcaseRoute) {
    return (
      <div
        className={`min-h-screen antialiased ${liteClass} ${
          isLight
            ? "ql-theme-light bg-[#F5F5F7] text-[#18181B]"
            : "dark bg-[#09090B] text-zinc-100"
        }`}
      >
        <SwRegistrar />
        <AmbientRouteBackdrop liteField={liteField} />
        <SandboxBanner />
        {children}
        {pathname === "/sandbox" && <LazyQuadmaxWidgets />}
      </div>
    );
  }

  const isBareCleanRoute =
    CLEAN_OS_ROUTES.includes(pathname) || pathname.startsWith("/verify/");

  if (isBareCleanRoute) {
    return (
      <div className={`min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased ${liteClass}`}>
        <SwRegistrar />
        <AmbientRouteBackdrop liteField={liteField} />
        <SandboxBanner />
        {children}
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen antialiased ${liteClass} ${
        isLight
          ? "ql-theme-light bg-[#F5F5F7] text-[#18181B]"
          : "dark bg-[#09090B] text-zinc-100"
      }`}
    >
      <LiveviewThemeProvider>
        <RoleProvider>
          <GovernorProvider>
            <SwRegistrar />
        <AmbientRouteBackdrop liteField={liteField} />
            <LazyCommandPalette />
            <div className="pb-16 lg:pb-0">
              <AppShell>{children}</AppShell>
            </div>
            <MobileFieldDock />
          </GovernorProvider>
        </RoleProvider>
      </LiveviewThemeProvider>
    </div>
  );
}

export default function RootChromeGate({ children }: { children: React.ReactNode }) {
  return (
    <UiThemeProvider>
      <QuadmaxDrawerProvider>
        <RootChromeContent>{children}</RootChromeContent>
      </QuadmaxDrawerProvider>
    </UiThemeProvider>
  );
}
