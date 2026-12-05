import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";

const PIN_ICON = L.divIcon({
  className: "",
  iconSize: [28, 36],
  iconAnchor: [14, 36],
  html: `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 24 32">
    <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20c0-6.6-5.4-12-12-12z" fill="#0f766e" stroke="#ffffff" stroke-width="2"/>
    <circle cx="12" cy="12" r="4.5" fill="#ffffff"/>
  </svg>`
});

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    }
  });
  return null;
}

interface LocationPickerMapProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}

export function LocationPickerMap({ lat, lng, onChange }: LocationPickerMapProps) {
  return (
    <div className="h-56 w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
      <MapContainer center={[lat, lng]} zoom={11} className="h-full w-full">
        <TileLayer
          attribution="&copy; OpenStreetMap"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickHandler onPick={onChange} />
        <Marker position={[lat, lng]} icon={PIN_ICON} />
      </MapContainer>
    </div>
  );
}
