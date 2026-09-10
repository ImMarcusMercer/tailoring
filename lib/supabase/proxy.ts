import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicKey, getSupabaseUrl, isDemoMode } from "./config";

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((cookie) => to.cookies.set(cookie));
  return to;
}

export async function updateSession(request: NextRequest) {
  if (isDemoMode()) return NextResponse.next({ request });

  const url = getSupabaseUrl();
  const key = getSupabasePublicKey();
  const path = request.nextUrl.pathname;
  const isAuthRoute = path.startsWith("/auth");
  const isPublicRoute = isAuthRoute || path === "/forbidden";

  if (!url || !key) {
    if (isPublicRoute) return NextResponse.next({ request });
    const login = request.nextUrl.clone();
    login.pathname = "/auth";
    login.searchParams.set("error", "Sign-in service is temporarily unavailable");
    return NextResponse.redirect(login);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // getClaims verifies the access-token signature. Never authorize from getSession().
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const signedIn = Boolean(claims?.sub);

  if (!signedIn && !isPublicRoute) {
    const login = request.nextUrl.clone();
    login.pathname = "/auth";
    login.searchParams.set("next", `${path}${request.nextUrl.search}`);
    return copyCookies(response, NextResponse.redirect(login));
  }

  if (signedIn && path === "/auth") {
    const dashboard = request.nextUrl.clone();
    dashboard.pathname = "/dashboard";
    dashboard.search = "";
    return copyCookies(response, NextResponse.redirect(dashboard));
  }

  return response;
}
