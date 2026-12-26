import { NextResponse, type NextRequest } from "next/server";

// One canonical address. The load balancer forwards plain-http and bare-domain requests here and this
// sends them on to https://www.crisiswatch.ca without the ":443" an ALB redirect would add.
const CANONICAL_HOST = "www.crisiswatch.ca";

export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const local = host === "localhost" || host === "127.0.0.1" || host === "" || /^10\.|^172\.|^192\.168\./.test(host);
  if (local || (host === CANONICAL_HOST && proto === "https")) return NextResponse.next();
  // The host is fixed first and the path set on it, so a path like "//evil.example" cannot change the destination.
  const url = new URL(`https://${CANONICAL_HOST}`);
  url.pathname = req.nextUrl.pathname.replace(/^\/+/, "/");
  url.search = req.nextUrl.search;
  if (url.hostname !== CANONICAL_HOST) return new NextResponse(null, { status: 400 });
  return NextResponse.redirect(url, 301);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
