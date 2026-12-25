"use client";

import { MapContainer, TileLayer, CircleMarker, Polyline, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { useLiveData } from "@/hooks/useLiveData";

interface FireHotspot {
  lat: number;
  lng: number;
  frp: number;
}
interface MetaData {
  fires: FireHotspot[];
  straitStatus: { status: string; disruptionLevel: number };
}

/** The places that matter for Gulf oil, with one line each on why. */
const PLACES: { name: string; lat: number; lng: number; note: string; kind: "chokepoint" | "terminal" | "port" }[] = [
  { name: "Strait of Hormuz", lat: 26.57, lng: 56.25, note: "21 miles wide; the only sea exit from the Gulf", kind: "chokepoint" },
  { name: "Kharg Island", lat: 29.23, lng: 50.32, note: "Iran's main crude export terminal", kind: "terminal" },
  { name: "Ras Tanura", lat: 26.64, lng: 50.16, note: "Saudi Arabia's largest export terminal", kind: "terminal" },
  { name: "Fujairah", lat: 25.12, lng: 56.34, note: "UAE port outside the Strait; end of the Habshan bypass pipeline", kind: "port" },
  { name: "Bandar Abbas", lat: 27.18, lng: 56.27, note: "Iran's main naval base on the Strait", kind: "port" },
  { name: "Al Basrah terminal", lat: 29.68, lng: 48.80, note: "Iraq's offshore export terminal", kind: "terminal" },
  { name: "Ras Laffan", lat: 25.91, lng: 51.56, note: "Qatar's LNG export hub", kind: "terminal" },
  { name: "Yanbu", lat: 24.09, lng: 38.06, note: "Red Sea end of Saudi Arabia's East-West pipeline, the main bypass", kind: "terminal" },
];

/** The tanker lane: Gulf terminals to the Strait and out into the Gulf of Oman. */
const LANE: [number, number][] = [
  [29.0, 49.6],
  [27.6, 51.2],
  [26.5, 53.2],
  [26.3, 55.6],
  [26.55, 56.3],
  [25.6, 57.2],
  [24.6, 58.6],
];

const COLOR = { chokepoint: "#ff3b3b", terminal: "#ffb020", port: "#4da3ff" };

export default function HormuzMap() {
  const { data: meta } = useLiveData<MetaData>("/api/meta", 300000);
  const fires = (meta?.fires ?? []).filter((f) => f.lat > 22 && f.lat < 31 && f.lng > 46 && f.lng < 60);
  const level = meta?.straitStatus?.disruptionLevel ?? 0;
  const laneColor = level > 70 ? "#ff3b3b" : level > 30 ? "#ffb020" : "#22c55e";

  return (
    <div className="glass-card overflow-hidden">
      <div className="px-5 py-4 border-b border-card-border flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="text-sm font-bold">Strait of Hormuz: the chokepoint and the terminals behind it</h3>
          <p className="text-[11px] text-muted mt-0.5">
            Tanker lane coloured by the modelled status ({meta?.straitStatus?.status ?? "—"}); orange dots are NASA FIRMS heat detections in the Gulf, last 24 h
          </p>
        </div>
        <a
          href="https://www.marinetraffic.com/en/ais/home/centerx:55.5/centery:26.2/zoom:8"
          target="_blank"
          rel="noopener nofollow"
          className="text-xs px-3 py-1.5 rounded-full border border-card-border text-accent-blue hover:bg-white/[0.04]"
        >
          Live vessel positions on MarineTraffic ↗
        </a>
      </div>
      <div className="px-5 py-2 border-b border-card-border flex flex-wrap items-center gap-4 text-[10px] text-muted">
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COLOR.chokepoint }} /> Chokepoint</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COLOR.terminal }} /> Export terminal</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COLOR.port }} /> Port / naval base</span>
        <span className="flex items-center gap-1.5"><span className="w-4 h-0.5" style={{ background: laneColor }} /> Tanker lane</span>
        <span className="ml-auto font-mono text-[9px]">{fires.length} heat detections in view</span>
      </div>
      <MapContainer center={[26.4, 53.0]} zoom={6} style={{ height: 480 }} scrollWheelZoom={false}>
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          attribution="Tiles &copy; Esri, HERE, Garmin, FAO, NOAA, USGS"
        />
        <Polyline positions={LANE} pathOptions={{ color: laneColor, weight: 3, opacity: 0.8, dashArray: "6 6" }} />
        {fires.map((f, i) => (
          <CircleMarker key={i} center={[f.lat, f.lng]} radius={3} pathOptions={{ color: "#f97316", fillColor: "#f97316", fillOpacity: 0.6, weight: 0 }} />
        ))}
        {PLACES.map((p) => (
          <CircleMarker
            key={p.name}
            center={[p.lat, p.lng]}
            radius={p.kind === "chokepoint" ? 9 : 6}
            pathOptions={{ color: COLOR[p.kind], fillColor: COLOR[p.kind], fillOpacity: 0.85, weight: 2 }}
          >
            <Tooltip direction="top" offset={[0, -6]} opacity={1}>
              <span className="font-semibold">{p.name}</span>
              <br />
              <span className="text-xs">{p.note}</span>
            </Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
