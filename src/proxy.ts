import { NextResponse, type NextRequest } from "next/server";

// One canonical address. The load balancer forwards plain-http and bare-domain requests here and this
// sends them on to https://www.crisiswatch.ca without the ":443" an ALB redirect would add.
const CANONICAL_HOST = "www.crisiswatch.ca";

export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const local = host === "localhost" || host === "127.0.0.1" || host === "" || /^10\.|^172\.|^192\.168\./.test(host);
  if (local || (host === CANONICAL_HOST && proto === "https")) return NextResponse.next();
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${CANONICAL_HOST}`);
  return NextResponse.redirect(url, 301);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
