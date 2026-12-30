import { NextResponse, type NextRequest } from "next/server";
import { verifyAccountToken, V2_ACCOUNT_COOKIE } from "@/lib/v2/accountAuth";
import { verifyV2SessionToken, V2_SESSION_COOKIE } from "@/lib/v2/sessionAuth";
import { SANDBOX_PUBLIC_URL } from "@/lib/sandbox/mode";

const PUBLIC_PAGE_PREFIXES = ["/login", "/auth", "/verify", "/deck", "/manual", "/changelog", "/privacy", "/terms"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Sandbox Showcase Mode (demo.quadillarcontech.me): allow frictionless UI browsing with zero prod DB writes
  if (process.env.NEXT_PUBLIC_APP_MODE === "sandbox" && !pathname.startsWith("/api/")) {
    if (pathname === "/" || pathname === "/projects" || pathname === "/v2") {
      const dest = request.nextUrl.clone();
      dest.pathname = "/sandbox";
      dest.search = "";
      return NextResponse.redirect(dest);
    }
    return NextResponse.next();
  }

  // On production host, forward /sandbox visitors directly to the live interactive sandbox host
  if (pathname === "/sandbox" || pathname.startsWith("/sandbox/")) {
    return NextResponse.redirect(`${SANDBOX_PUBLIC_URL.replace(/\/$/, "")}${pathname}${search}`);
  }

    // Allow API routes (each enforces strict 401/403 JSON auth) and static/PWA files
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname.startsWith("/opengraph-image") ||
    pathname.startsWith("/twitter-image")
  ) {
    return NextResponse.next();
  }

  const accountCookie = request.cookies.get(V2_ACCOUNT_COOKIE)?.value;
  const account = await verifyAccountToken(accountCookie);
  const projectSession = verifyV2SessionToken(request.cookies.get(V2_SESSION_COOKIE)?.value);
  const hasProjectSession = Boolean(projectSession);
  const hasConsoleAccess = Boolean(account?.consoleAccess || projectSession?.consoleAccess);

  const isPublicPage = PUBLIC_PAGE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  // 1) HARD AUTH WALL: Unauthenticated users are strictly redirected to /login (preserving ?invite=...)
  if (!account) {
    if (isPublicPage) {
      return NextResponse.next();
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    const invite = request.nextUrl.searchParams.get("invite");
    loginUrl.search = "";
    if (invite) {
      loginUrl.searchParams.set("invite", invite);
    } else if (pathname !== "/" && pathname !== "/projects") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  // 2) Already signed-in user visiting /login (without a pending invite) -> jump straight to /projects
  if (pathname === "/login" && !request.nextUrl.searchParams.get("invite")) {
    const dest = request.nextUrl.clone();
    dest.pathname = hasProjectSession ? "/" : "/projects";
    dest.search = "";
    return NextResponse.redirect(dest);
  }

  // 3) Root "/" or "/v2" without an active project (and without ?invite=) -> land cleanly on /projects
  if ((pathname === "/" || pathname === "/v2") && !hasProjectSession && !request.nextUrl.searchParams.get("invite")) {
    const dest = request.nextUrl.clone();
    dest.pathname = "/projects";
    dest.search = "";
    return NextResponse.redirect(dest);
  }

  // 4) Legacy Pro Console & Deep Engineering Routes:
  //    Require BOTH an active project session AND technical/commercial consoleAccess (never Homeowners/Supervisors)
  const isCleanOsRoute =
    pathname === "/" ||
    pathname === "/v2" ||
    pathname === "/projects" ||
    isPublicPage;

  if (!isCleanOsRoute) {
    if (!hasProjectSession || !hasConsoleAccess) {
      const dest = request.nextUrl.clone();
      dest.pathname = hasProjectSession ? "/" : "/projects";
      dest.search = "";
      return NextResponse.redirect(dest);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)",
  ],
};
