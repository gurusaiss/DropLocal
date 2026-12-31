import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Geolocation } from '@capacitor/geolocation';
import { Crosshair, MapPin, X } from 'lucide-react';
import { ELAMANCHILI_CENTER, IS_USING_DEV_TILES, MAP_ATTRIBUTION, MAP_TILE_URL } from '@/lib/maps';

interface MapPinPickerProps {
  label: string;
  lat: number | null;
  lng: number | null;
  fallbackCenter?: { lat: number; lng: number } | null;
  onChange: (coords: { lat: number; lng: number }) => void;
}

/**
 * On-demand map pin picker.
 * Does NOT load map tiles until the user taps "Pick on Map" — saves mobile data on 3G/4G.
 */
export const MapPinPicker: React.FC<MapPinPickerProps> = ({
  label,
  lat,
  lng,
  fallbackCenter,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  const handleUseGps = async () => {
    setGpsError(null);
    setGpsLoading(true);
    try {
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 12000,
      });
      const coords = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      };
      onChange(coords);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.setView([coords.lat, coords.lng], 16);
      }
    } catch {
      // Fallback to standard browser geolocation
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const coords = {
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
            };
            onChange(coords);
            if (mapInstanceRef.current) {
              mapInstanceRef.current.setView([coords.lat, coords.lng], 16);
            }
            setGpsLoading(false);
          },
          () => {
            setGpsError('Location permission denied or GPS unavailable. You can still type your village & landmark.');
            setGpsLoading(false);
          },
          { timeout: 10000 },
        );
        return;
      }
      setGpsError('GPS unavailable. Enter village name & landmark instead.');
    } finally {
      setGpsLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !mapContainerRef.current) return;

    const startLat = lat ?? fallbackCenter?.lat ?? ELAMANCHILI_CENTER.lat;
    const startLng = lng ?? fallbackCenter?.lng ?? ELAMANCHILI_CENTER.lng;

    const map = L.map(mapContainerRef.current, {
      center: [startLat, startLng],
      zoom: lat !== null ? 16 : 13,
      zoomControl: true,
    });

    L.tileLayer(MAP_TILE_URL, {
      attribution: MAP_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const marker = L.circleMarker([startLat, startLng], {
      radius: 9,
      color: '#0f766e',
      weight: 3,
      fillColor: '#14b8a6',
      fillOpacity: 0.9,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const next = {
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      };
      marker.setLatLng([next.lat, next.lng]);
      onChange(next);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (markerRef.current && lat !== null && lng !== null) {
      markerRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleUseGps}
          disabled={gpsLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {gpsLoading ? 'Getting GPS...' : 'Use Current GPS'}
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          {open ? <X className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
          {open ? 'Hide Map' : 'Pin on Map (Optional)'}
        </button>
        {lat !== null && lng !== null && (
          <span className="text-[11px] font-mono text-teal-800 bg-teal-50 px-2 py-1 rounded">
            Pinned: {lat.toFixed(4)}, {lng.toFixed(4)}
          </span>
        )}
      </div>

      {gpsError && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">{gpsError}</p>}

      {open && (
        <div className="rounded-xl border border-stone-300 overflow-hidden bg-stone-100">
          <div className="px-3 py-1.5 bg-stone-50 border-b border-stone-200 flex items-center justify-between text-[11px] text-stone-600">
            <span>Tap anywhere on the map to place the {label.toLowerCase()} pin.</span>
          </div>
          <div ref={mapContainerRef} className="h-52 w-full" />
          {IS_USING_DEV_TILES && (
            <div className="px-3 py-1 bg-amber-50 border-t border-amber-200 text-[10px] text-amber-900">
              Dev fallback map tiles active. Configure <code>VITE_MAP_TILE_URL</code> for commercial production.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
