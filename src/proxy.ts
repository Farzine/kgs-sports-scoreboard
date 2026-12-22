import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends signed-out visitors to the sign-in page early. This only looks for a
 * cookie. Pages, actions and services check the session and the permission.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/admin/login" || request.cookies.has("kite_session"))
    return NextResponse.next();
  const url = new URL("/admin/login", request.url);
  if (pathname !== "/admin") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/admin/:path*"] };
