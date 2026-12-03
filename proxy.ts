import { NextResponse, type NextRequest } from "next/server";

/** Optimistic check only: real authorisation happens in every API route. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const open = pathname === "/staff" || pathname.startsWith("/staff/login") || pathname.startsWith("/staff/reset");
  if (!open && !request.cookies.has("sh_session")) {
    const url = new URL("/staff/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/staff/:path*"],
};
