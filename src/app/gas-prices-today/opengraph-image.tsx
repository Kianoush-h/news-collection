import { buildOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-image-builder";
import { dbGet, ensureStarted } from "@/lib/db";

export const alt = "Gas prices today across the United States";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function OGImage() {
  ensureStarted();
  const prices = dbGet<{ gasoline?: { price: number; changePct: number } }>("prices");
  const gas = prices?.gasoline;
  return buildOgImage({
    eyebrow: "Gas prices today",
    title: gas ? `RBOB gasoline $${gas.price.toFixed(2)} (${gas.changePct >= 0 ? "+" : ""}${gas.changePct.toFixed(1)}%)` : "US gas prices, live",
    subtitle: "Wholesale gasoline, estimated pump prices by state and how the Gulf crisis feeds through.",
    accent: "green",
    badge: "LIVE",
  });
}
