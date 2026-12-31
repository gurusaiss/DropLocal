export const ELAMANCHILI_CENTER = { lat: 17.5519, lng: 82.8529 };

const configuredTileUrl = import.meta.env.VITE_MAP_TILE_URL as string | undefined;
const configuredAttribution = import.meta.env.VITE_MAP_ATTRIBUTION as string | undefined;

export const MAP_TILE_URL =
  configuredTileUrl && configuredTileUrl.trim().length > 0
    ? configuredTileUrl.trim()
    : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

export const MAP_ATTRIBUTION =
  configuredAttribution && configuredAttribution.trim().length > 0
    ? configuredAttribution.trim()
    : '© OpenStreetMap contributors';

export const IS_USING_DEV_TILES = !configuredTileUrl || configuredTileUrl.trim().length === 0;

/** Opens free turn-by-turn navigation in the native Google Maps app / browser. */
export function getGoogleMapsNavUrl(params: {
  lat?: number | null;
  lng?: number | null;
  landmark?: string;
}): string {
  if (params.lat !== null && params.lat !== undefined && params.lng !== null && params.lng !== undefined) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
      `${params.lat},${params.lng}`,
    )}`;
  }
  const query = `${params.landmark ?? 'Elamanchili'}, Andhra Pradesh`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}
