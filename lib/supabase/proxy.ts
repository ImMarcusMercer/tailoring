import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicKey, getSupabaseUrl, isDemoMode } from "./config";
import {guestCookie,isPublicBrowsePath} from '../guest-access';
import {safeNextPath} from '../safe-redirect';

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((cookie) => to.cookies.set(cookie));
  return to;
}

export async function updateSession(request: NextRequest) {
  const path=request.nextUrl.pathname;
  const isPublicRoute=isPublicBrowsePath(path);
  const loginResponse=()=>{
    if(path.startsWith('/api/'))return NextResponse.json({error:'Sign in required.'},{status:401});
    const login=request.nextUrl.clone();login.pathname='/auth';login.search='';login.searchParams.set('next',`${path}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  };
  if (isDemoMode()) {
    if(request.cookies.get(guestCookie)?.value==='1'&&!isPublicRoute)return loginResponse();
    return NextResponse.next({ request });
  }

  const url = getSupabaseUrl();
  const key = getSupabasePublicKey();

  if (!url || !key) {
    if (isPublicRoute) return NextResponse.next({ request });
    return loginResponse();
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
    return copyCookies(response, loginResponse());
  }

  if (signedIn && path === "/auth") {
    const dashboard = request.nextUrl.clone();
    const target=new URL(safeNextPath(request.nextUrl.searchParams.get('next')),request.url);
    dashboard.pathname=target.pathname;dashboard.search=target.search;
    return copyCookies(response, NextResponse.redirect(dashboard));
  }

  return response;
}
