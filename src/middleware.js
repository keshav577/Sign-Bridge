import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

/* =====================================================================
   Route protection. Runs before a page is shown.
   Public:     Home (/), /login, /signup, /forgot-password, /reset-password
   Protected:  everything listed in `matcher` below. No valid login cookie
               means a redirect to /login?next=<the page they wanted>.
   (The private APIs also check the user themselves; this is the first gate.)
   ===================================================================== */

export async function middleware(request) {
  const token = request.cookies.get("sb_session")?.value;
  let valid = false;
  if (token && process.env.JWT_SECRET) {
    try {
      await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));
      valid = true;
    } catch {}
  }
  if (valid) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  const response = NextResponse.redirect(url);
  if (token) response.cookies.delete("sb_session");
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/speech-to-sign/:path*", "/sign-recognition/:path*", "/live-communication/:path*", "/history/:path*"],
};
