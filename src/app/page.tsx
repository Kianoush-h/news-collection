import HomeClient from "./HomeClient";
import { initialData } from "@/lib/initial";

// Rendered on the server with the latest snapshot, so the numbers are in the page before any script runs.
export const dynamic = "force-dynamic";

export default function Page() {
  return <HomeClient initial={initialData(["BZ=F", "RB=F"])} />;
}
