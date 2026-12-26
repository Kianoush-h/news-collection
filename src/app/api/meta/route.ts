import { NextResponse } from "next/server";
import { ensureStarted } from "@/lib/db";
import { buildMeta } from "@/lib/meta";

export async function GET() {
  ensureStarted();
  return NextResponse.json(buildMeta(), {
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=900",
    },
  });
}
