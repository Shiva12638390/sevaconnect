import { useEffect } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import { computeRadiusCircleBounds, isValidLatLng } from "../../lib/locationSearch";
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

function FitRadiusBounds({ lat, lng, radiusKm }: { lat: number; lng: number; radiusKm: number }) {
  const map = useMap();
  useEffect(() => {
    if (!isValidLatLng(lat, lng) || !Number.isFinite(radiusKm) || radiusKm <= 0) return;
    const [[south, west], [north, east]] = computeRadiusCircleBounds(lat, lng, radiusKm);
    const bounds = L.latLngBounds([south, west], [north, east]);
    const fit = () => {
      map.invalidateSize({ animate: false });
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15, animate: false });
    };
    fit();
    // Re-sync once route transition settles so container width/height matches Leaflet projection
    const timer = window.setTimeout(fit, 260);
    return () => window.clearTimeout(timer);
  }, [lat, lng, radiusKm, map]);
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
  const hasOrigin = isValidLatLng(origin.lat, origin.lng);
  const center: [number, number] = hasOrigin ? [origin.lat, origin.lng] : [28.6139, 77.209];

  return (
    <div
      data-testid="nearby-map-container"
      data-center-lat={center[0]}
      data-center-lng={center[1]}
      data-radius-km={radiusKm}
      className={`w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 ${heightClass}`}
    >
      <MapContainer center={center} zoom={11} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitRadiusBounds lat={center[0]} lng={center[1]} radiusKm={radiusKm} />

        <Circle
          center={center}
          radius={radiusKm * 1000}
          pathOptions={{ color: "#0f766e", fillColor: "#14b8a6", fillOpacity: 0.08, dashArray: "6 6" }}
        />

        <Marker position={center} icon={USER_ICON}>
          <Popup>
            <div className="min-w-0 max-w-[220px] space-y-0.5 text-xs [overflow-wrap:anywhere]">
              <div className="font-semibold text-slate-900">{origin.label}</div>
              <div className="text-slate-500">Radius: {radiusKm} km</div>
            </div>
          </Popup>
        </Marker>

        {events.map((ev) => {
          if (!isValidLatLng(ev.lat, ev.lng)) return null;
          const evLat = Number(ev.lat);
          const evLng = Number(ev.lng);
          const icon = ev.status === "open" ? OPEN_ICON : FULL_ICON;
          return (
            <Marker key={ev.id} position={[evLat, evLng]} icon={icon}>
              <Popup>
                <div className="min-w-[180px] max-w-[240px] space-y-1.5 text-xs [overflow-wrap:anywhere]">
                  <div className="font-semibold text-slate-900 line-clamp-2">{ev.title}</div>
                  <div className="text-slate-600">
                    {ev.cause} • {ev.city}
                  </div>
                  {typeof ev.distance_km === "number" && (
                    <div className="font-medium text-teal-700">{ev.distance_km} km away</div>
                  )}
                  <div className="text-slate-600">
                    {ev.open_spots} / {ev.volunteers_needed} spots open
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      to={`/events/${ev.id}`}
                      className="rounded bg-teal-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-teal-800"
                    >
                      Details
                    </Link>
                    <a
                      href={buildDirectionsUrl(evLat, evLng, origin)}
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
