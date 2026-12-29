export interface LocationSuggestion {
  id: string;
  name: string;
  subtitle: string;
  label: string;
  lat: number;
  lon: number;
}

interface PhotonProperties {
  osm_type?: string;
  osm_id?: number;
  name?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state?: string;
  country?: string;
  locality?: string;
  district?: string;
}

interface PhotonFeature {
  properties?: PhotonProperties;
  geometry?: { coordinates?: [number, number] };
}

interface NominatimItem {
  place_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state?: string;
    region?: string;
    country?: string;
  };
}

function dedupeParts(parts: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function formatPhotonFeature(feature: PhotonFeature, idx = 0): LocationSuggestion | null {
  const props = feature.properties || {};
  const coords = feature.geometry?.coordinates;
  const lon = Array.isArray(coords) ? Number(coords[0]) : NaN;
  const lat = Array.isArray(coords) ? Number(coords[1]) : NaN;
  const primary = (props.name || props.city || props.town || props.village || props.locality || props.state || props.country || '').trim();
  if (!primary) return null;

  const secondaryParts = dedupeParts([
    props.city || props.town || props.village || props.district,
    props.state || props.county,
    props.country,
  ]).filter((part) => part.toLowerCase() !== primary.toLowerCase());

  const subtitle = secondaryParts.join(', ');
  const label = subtitle ? `${primary}, ${subtitle}` : primary;
  const id = `${props.osm_type || 'p'}_${props.osm_id ?? idx}`;

  return {
    id,
    name: primary,
    subtitle,
    label,
    lat: Number.isFinite(lat) ? lat : 0,
    lon: Number.isFinite(lon) ? lon : 0,
  };
}

export function formatNominatimItem(item: NominatimItem, idx = 0): LocationSuggestion | null {
  const addr = item.address || {};
  const primary = (
    item.name ||
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.state ||
    addr.country ||
    (item.display_name ? item.display_name.split(',')[0] : '')
  ).trim();
  if (!primary) return null;

  const secondaryParts = dedupeParts([
    addr.city || addr.town || addr.village || addr.municipality,
    addr.state || addr.region || addr.county,
    addr.country,
  ]).filter((part) => part.toLowerCase() !== primary.toLowerCase());

  const subtitle = secondaryParts.join(', ');
  const label = subtitle ? `${primary}, ${subtitle}` : item.display_name?.trim() || primary;

  return {
    id: `nom_${item.place_id ?? idx}`,
    name: primary,
    subtitle,
    label,
    lat: Number(item.lat) || 0,
    lon: Number(item.lon) || 0,
  };
}

function dedupeSuggestions(items: LocationSuggestion[], limit = 6): LocationSuggestion[] {
  const seen = new Set<string>();
  const out: LocationSuggestion[] = [];
  for (const item of items) {
    const key = item.label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal
): Promise<LocationSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=8&lang=en`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const parsed = (data.features || [])
        .map((f, idx) => formatPhotonFeature(f, idx))
        .filter((x): x is LocationSuggestion => Boolean(x));
      if (parsed.length > 0) return dedupeSuggestions(parsed, 6);
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
  }

  const fallbackUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&accept-language=en&limit=6&q=${encodeURIComponent(trimmed)}`;
  const res = await fetch(fallbackUrl, { signal });
  if (!res.ok) {
    throw new Error('Could not search locations right now.');
  }
  const list = (await res.json()) as NominatimItem[];
  return dedupeSuggestions(
    (Array.isArray(list) ? list : [])
      .map((item, idx) => formatNominatimItem(item, idx))
      .filter((x): x is LocationSuggestion => Boolean(x)),
    6
  );
}

export async function reverseGeocodeLocation(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const url = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&lang=en`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const first = (data.features || [])
        .map((f, idx) => formatPhotonFeature(f, idx))
        .find((x): x is LocationSuggestion => Boolean(x));
      if (first) return first.subtitle || first.label;
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
  }

  const fallbackUrl = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&accept-language=en&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
  const res = await fetch(fallbackUrl, { signal });
  if (!res.ok) return null;
  const item = (await res.json()) as NominatimItem;
  const parsed = formatNominatimItem(item, 0);
  return parsed ? parsed.label : null;
}
