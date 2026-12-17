/**
 * Converts a "DD/MM/YYYY" string into "YYYY-MM-DD", or returns undefined if invalid.
 */
export function toIsoDate(ddmmyyyy: string): string | undefined {
  const parts = ddmmyyyy.trim().split('/');
  if (parts.length !== 3) {
    return undefined;
  }
  const [dd, mm, yyyy] = parts;
  if (!dd || !mm || !yyyy || yyyy.length !== 4) {
    return undefined;
  }
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

/**
 * Normalizes an unknown note payload (e.g. string | null | {}) into a trimmed non-empty string or null.
 */
export function normalizeNote(note: unknown): string | null {
  if (typeof note !== 'string') {
    return null;
  }
  const trimmed = note.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Extracts a display name from either a string or a person object.
 */
export function resolvePersonName(
  person:
    | { id?: number; fullName?: string; name?: string }
    | string
    | null
    | undefined,
): string | null {
  if (!person) {
    return null;
  }
  if (typeof person === 'string') {
    return person.trim() || null;
  }
  return person.fullName?.trim() || person.name?.trim() || null;
}

/**
 * Calculates Haversine distance in meters between two GPS coordinates.
 */
export function getDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusMeters = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(
    earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)),
  );
}
