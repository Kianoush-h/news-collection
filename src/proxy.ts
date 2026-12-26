import { NextResponse, type NextRequest } from "next/server";

/** Same-length, constant-time string comparison. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// One canonical address. The load balancer forwards plain-http and bare-domain requests here and this
// sends them on to https://www.crisiswatch.ca without the ":443" an ALB redirect would add.
const CANONICAL_HOST = "www.crisiswatch.ca";

/** A per-request content security policy: only scripts carrying this request's nonce (and what they load) run. */
function policy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://www.googletagmanager.com`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://server.arcgisonline.com https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  // Behind CloudFront the viewer's scheme arrives in CloudFront-Forwarded-Proto; the load balancer's header only describes the edge-to-origin hop.
  const proto = req.headers.get("cloudfront-forwarded-proto") ?? req.headers.get("x-forwarded-proto") ?? "https";
  const local = host === "localhost" || host === "127.0.0.1" || host === "" || /^10\.|^172\.|^192\.168\./.test(host);
  // Only the CloudFront edge may reach this app: it adds a secret header the load balancer forwards.
  // Without a matching header the forwarded-address headers cannot be trusted, so the request is refused.
  const expected = process.env.ORIGIN_VERIFY ?? "";
  if (!local && expected && !same(req.headers.get("x-origin-verify") ?? "", expected)) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  if (!(local || (host === CANONICAL_HOST && proto === "https"))) {
    // The host is fixed first and the path set on it, so a path like "//evil.example" cannot change the destination.
    const url = new URL(`https://${CANONICAL_HOST}`);
    url.pathname = req.nextUrl.pathname.replace(/^\/+/, "/");
    url.search = req.nextUrl.search;
    if (url.hostname !== CANONICAL_HOST) return new NextResponse(null, { status: 400 });
    return NextResponse.redirect(url, 301);
  }
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const csp = policy(nonce);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
