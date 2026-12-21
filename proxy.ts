import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/")) {
    if (req.method !== "GET" && req.method !== "HEAD" && req.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "Запрос с другого сайта отклонён" }, { status: 403 });
    }
    return;
  }
  if (req.headers.get("sec-fetch-dest") !== "document" || req.headers.has("rsc")) return;
  return NextResponse.redirect(new URL("/", req.url));
}

export const config = {
  matcher: ["/api/:path*", "/((?!api|_next|house/|issue/|.*\\.).+)"],
};
