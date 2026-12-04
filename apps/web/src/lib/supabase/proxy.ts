import type { Database } from "@iassistent/db";
import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { getEnv } from "@/lib/env";
import { pilotAllows, pilotFallback } from "@/lib/pilot-paths";

const PUBLIC_PATHS = ["/login", "/signup", "/auth"];

/** Caches for a few minutes whether the account is a pilot ("<user id>:1" or ":0"). */
const PILOT_COOKIE = "iassistent-pilot";
const PILOT_COOKIE_SECONDS = 300;

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Refreshes the Supabase session cookie and guards private routes. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const env = getEnv();
  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Do not put code between createServerClient and getClaims (session refresh).
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);
  const { pathname } = request.nextUrl;

  if (!isLoggedIn && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (isLoggedIn && (pathname === "/login" || pathname === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/teams";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // A pilot account only opens the pilot modules (UI only: RLS still guards the data).
  const sub = data?.claims?.sub;
  if (sub && !isPublic(pathname) && !pilotAllows(pathname)) {
    const cached = request.cookies.get(PILOT_COOKIE)?.value;
    let pilot: boolean;
    let fresh: string | null = null;
    if (cached?.startsWith(`${sub}:`)) {
      pilot = cached.endsWith(":1");
    } else {
      const { data: row } = await supabase.from("coaches").select("pilot").eq("id", sub).maybeSingle();
      pilot = row?.pilot ?? false;
      fresh = `${sub}:${pilot ? 1 : 0}`;
    }
    if (pilot) {
      const url = request.nextUrl.clone();
      url.pathname = pilotFallback(pathname);
      url.search = "";
      const redirect = NextResponse.redirect(url);
      // Keep the refreshed session cookies.
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      response = redirect;
    }
    if (fresh) {
      response.cookies.set(PILOT_COOKIE, fresh, {
        path: "/",
        maxAge: PILOT_COOKIE_SECONDS,
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
      });
    }
  }

  return response;
}
