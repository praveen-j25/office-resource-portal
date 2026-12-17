import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { sessionCookieName, useSecureCookies } from "@/lib/auth/auth.config";

function getDashboardForRole(role?: string): string {
  if (role === "super_admin") return "/md/dashboard";
  if (role === "admin") return "/admin/dashboard";
  if (role === "employee") return "/employee/dashboard";
  return "/login";
}

const PUBLIC_AUTH_PATHS = new Set([
  "/login",
  "/forgot-password",
  "/reset-password",
  "/register",
  "/signup",
]);

export async function proxy(req: NextRequest) {
  const rawToken = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
    cookieName: sessionCookieName,
    secureCookie: useSecureCookies,
  });

  const isExpired =
    Boolean(rawToken?.sessionExpired) ||
    Boolean(
      rawToken?.sessionExp &&
        Math.floor(Date.now() / 1000) > Number(rawToken.sessionExp),
    );
  const token = isExpired ? null : rawToken;

  const path = req.nextUrl.pathname;
  const role = token?.role as string | undefined;

  // Public auth & onboarding notice pages
  if (PUBLIC_AUTH_PATHS.has(path)) {
    if (token && role) {
      return NextResponse.redirect(new URL(getDashboardForRole(role), req.url));
    }
    return NextResponse.next();
  }

  // Root path redirect
  if (path === "/") {
    if (token && role) {
      return NextResponse.redirect(new URL(getDashboardForRole(role), req.url));
    }
    return NextResponse.redirect(new URL("/login", req.url));
  }

  // Protected role portals
  if (!token || !token.id) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", path);
    return NextResponse.redirect(loginUrl);
  }

  if (path.startsWith("/md") && role !== "super_admin") {
    return NextResponse.redirect(new URL(getDashboardForRole(role), req.url));
  }
  if (path.startsWith("/admin") && role !== "admin") {
    return NextResponse.redirect(new URL(getDashboardForRole(role), req.url));
  }
  if (path.startsWith("/employee") && role !== "employee") {
    return NextResponse.redirect(new URL(getDashboardForRole(role), req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|public|.*\\.png$|.*\\.svg$|.*\\.ico$).*)",
  ],
};
