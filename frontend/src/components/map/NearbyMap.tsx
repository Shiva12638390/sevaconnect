import { useEffect } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import { EventItem } from "../../types";

function makePinIcon(color: string) {
  return L.divIcon({
    className: "",
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -32],
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 24 32">
      <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20c0-6.6-5.4-12-12-12z" fill="${color}" stroke="#ffffff" stroke-width="2"/>
      <circle cx="12" cy="12" r="4.5" fill="#ffffff"/>
    </svg>`
  });
}

const USER_ICON = makePinIcon("#2563eb");
const OPEN_ICON = makePinIcon("#0f766e");
const FULL_ICON = makePinIcon("#6366f1");

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng]);
  }, [lat, lng, map]);
  return null;
}

export function buildDirectionsUrl(destLat: number, destLng: number, origin?: { lat: number; lng: number } | null) {
  const base = `https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}`;
  return origin ? `${base}&origin=${origin.lat},${origin.lng}` : base;
}

interface NearbyMapProps {
  origin: { lat: number; lng: number; label: string };
  radiusKm: number;
  events: EventItem[];
  heightClass?: string;
}

export function NearbyMap({ origin, radiusKm, events, heightClass = "h-[420px]" }: NearbyMapProps) {
  return (
    <div className={`w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 ${heightClass}`}>
      <MapContainer center={[origin.lat, origin.lng]} zoom={11} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter lat={origin.lat} lng={origin.lng} />

        <Circle
          center={[origin.lat, origin.lng]}
          radius={radiusKm * 1000}
          pathOptions={{ color: "#0f766e", fillColor: "#14b8a6", fillOpacity: 0.08, dashArray: "6 6" }}
        />

        <Marker position={[origin.lat, origin.lng]} icon={USER_ICON}>
          <Popup>
            <div className="text-xs font-semibold">{origin.label}</div>
            <div className="text-xs text-slate-500">Radius: {radiusKm} km</div>
          </Popup>
        </Marker>

        {events.map((ev) => {
          if (ev.lat === null || ev.lng === null) return null;
          const icon = ev.status === "open" ? OPEN_ICON : FULL_ICON;
          return (
            <Marker key={ev.id} position={[ev.lat, ev.lng]} icon={icon}>
              <Popup>
                <div className="min-w-[180px] space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900">{ev.title}</div>
                  <div className="text-slate-600">
                    {ev.cause} • {ev.city}
                  </div>
                  {typeof ev.distance_km === "number" && (
                    <div className="font-medium text-teal-700">{ev.distance_km} km away</div>
                  )}
                  <div className="text-slate-600">
                    {ev.open_spots} / {ev.volunteers_needed} spots open
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Link
                      to={`/events/${ev.id}`}
                      className="rounded bg-teal-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-teal-800"
                    >
                      Details
                    </Link>
                    <a
                      href={buildDirectionsUrl(ev.lat, ev.lng, origin)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Directions
                    </a>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
