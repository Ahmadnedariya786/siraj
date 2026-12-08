export const LOCATION_STORAGE_KEY = 'location-storage';
export const LOCATION_BACKUP_KEY = 'noor_location_backup_v1';
export const LOCATION_REPAIR_DONE_KEY = 'noor_location_repair_v1_done';
export const LOCATION_RESET_DETECTED_KEY = 'noor_location_reset_detected';

export const FALLBACK_LOCATIONS = {
  'Asia/Kolkata': { name: 'New Delhi', lat: 28.6139, lon: 77.2090 },
  'Asia/Calcutta': { name: 'New Delhi', lat: 28.6139, lon: 77.2090 },
  'Asia/Karachi': { name: 'Karachi', lat: 24.8607, lon: 67.0011 },
  'Asia/Dhaka': { name: 'Dhaka', lat: 23.8103, lon: 90.4125 },
  'Asia/Jakarta': { name: 'Jakarta', lat: -6.2088, lon: 106.8456 },
  'Asia/Makassar': { name: 'Makassar', lat: -5.1429, lon: 119.4126 },
  'Asia/Jayapura': { name: 'Jayapura', lat: -2.5337, lon: 140.7031 },
  'Asia/Istanbul': { name: 'Istanbul', lat: 41.0082, lon: 28.9784 },
  'Asia/Riyadh': { name: 'Riyadh', lat: 24.7136, lon: 46.6753 },
  'Asia/Cairo': { name: 'Cairo', lat: 30.0444, lon: 31.2357 },
  'Asia/Dubai': { name: 'Dubai', lat: 25.2048, lon: 55.2708 },
  'Asia/Tehran': { name: 'Tehran', lat: 35.6892, lon: 51.389 },
  'Europe/London': { name: 'London', lat: 51.5074, lon: -0.1278 },
  'America/New_York': { name: 'New York', lat: 40.7128, lon: -74.006 },
  'America/Los_Angeles': { name: 'Los Angeles', lat: 34.0522, lon: -118.2437 },
  'Australia/Sydney': { name: 'Sydney', lat: -33.8688, lon: 151.2093 },
} as const;

const DEFAULT_FALLBACK_LOCATION = { name: 'Mecca', lat: 21.3891, lon: 39.8579 } as const;

export function getFallbackLocationByTimezone(timezone: string) {
  return FALLBACK_LOCATIONS[timezone as keyof typeof FALLBACK_LOCATIONS] ?? DEFAULT_FALLBACK_LOCATION;
}

export interface StoredLocationPayload {
  latitude: number;
  longitude: number;
  locationName?: string;
  city?: string;
  country?: string;
  timeZone?: string;
  source?: string;
  isIpBased?: boolean;
  isFallback?: boolean;
  lastUpdated?: string;
  timestamp?: string;
}

function isNewDelhiFallbackCoords(lat?: number, lon?: number, name?: string): boolean {
  const lower = (name || '').toLowerCase();
  const isNamedDelhi = lower === 'new delhi' || lower.startsWith('new delhi,') || lower.includes('new delhi (fallback)');
  const nearDelhi = typeof lat === 'number' && typeof lon === 'number'
    && Math.abs(lat - 28.6139) < 0.05 && Math.abs(lon - 77.2090) < 0.05;
  return isNamedDelhi || nearDelhi;
}

export function isFallbackLocationPayload(loc: Partial<StoredLocationPayload> | null | undefined): boolean {
  if (!loc) return false;
  if (loc.isFallback === true || loc.source === 'default' || loc.source === 'timezone-fallback') {
    return true;
  }
  const name = loc.locationName || loc.city || '';
  if (name.includes('(fallback)')) {
    return true;
  }
  return false;
}

/**
 * Single authoritative reader for the saved-city key (`location-storage`).
 * Returns null if no valid non-fallback location is persisted.
 */
export function readAuthoritativeSavedLocation(): StoredLocationPayload | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocationPayload>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.latitude !== 'number' ||
      typeof parsed.longitude !== 'number' ||
      !Number.isFinite(parsed.latitude) ||
      !Number.isFinite(parsed.longitude)
    ) {
      return null;
    }
    if (isFallbackLocationPayload(parsed)) {
      return null;
    }
    return parsed as StoredLocationPayload;
  } catch {
    return null;
  }
}

/**
 * Persist a verified (non-fallback) location to the single authoritative key
 * and update the backup snapshot. Offline/fallback paths must NEVER call this.
 */
export function saveAuthoritativeLocation(loc: StoredLocationPayload): boolean {
  if (typeof localStorage === 'undefined') return false;
  if (
    !Number.isFinite(loc.latitude) ||
    !Number.isFinite(loc.longitude) ||
    isFallbackLocationPayload(loc)
  ) {
    return false;
  }
  try {
    const nowIso = loc.lastUpdated || loc.timestamp || new Date().toISOString();
    const payload: StoredLocationPayload = {
      ...loc,
      lastUpdated: nowIso,
      timestamp: nowIso,
      isFallback: false,
      source: loc.source && loc.source !== 'default' ? loc.source : 'stored',
    };
    // codeql[js/clear-text-storage-of-sensitive-information] "Non-sensitive public city coordinates for prayer calculation, not credentials"
    // codeql[js/sensitive-data-in-storage] "Non-sensitive public city coordinates for prayer calculation, not credentials"
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(payload));
    // codeql[js/clear-text-storage-of-sensitive-information] "Non-sensitive public city coordinates for prayer calculation, not credentials"
    localStorage.setItem(LOCATION_BACKUP_KEY, JSON.stringify(payload));
    localStorage.removeItem(LOCATION_RESET_DETECTED_KEY);
    return true;
  } catch {
    return false;
  }
}

function tryExtractValidBackupCity(raw: string | null): StoredLocationPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    // Handle backup snapshot envelope { data: { 'location-storage': '...' } }
    if (parsed.data && typeof parsed.data === 'object' && parsed.data[LOCATION_STORAGE_KEY]) {
      return tryExtractValidBackupCity(
        typeof parsed.data[LOCATION_STORAGE_KEY] === 'string'
          ? parsed.data[LOCATION_STORAGE_KEY]
          : JSON.stringify(parsed.data[LOCATION_STORAGE_KEY])
      );
    }
    const lat = typeof parsed.latitude === 'number' ? parsed.latitude : parsed.lat;
    const lon = typeof parsed.longitude === 'number' ? parsed.longitude : parsed.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      return null;
    }
    const name = parsed.locationName || parsed.name || (parsed.city && parsed.country ? `${parsed.city}, ${parsed.country}` : parsed.city);
    if (isFallbackLocationPayload(parsed) || isNewDelhiFallbackCoords(lat, lon, name)) {
      return null;
    }
    return {
      latitude: lat,
      longitude: lon,
      locationName: name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
      city: parsed.city || (typeof name === 'string' ? name.split(',')[0]?.trim() : undefined),
      country: parsed.country,
      timeZone: parsed.timeZone || parsed.timezone,
      source: 'restored',
      isIpBased: false,
      isFallback: false,
      lastUpdated: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function findBackupPreviousCity(): StoredLocationPayload | null {
  if (typeof localStorage === 'undefined') return null;

  // 1. Direct backup keys
  const candidateKeys = [
    LOCATION_BACKUP_KEY,
    'user_selected_location',
    'user_location',
    'user-location-data',
  ];
  for (const key of candidateKeys) {
    const found = tryExtractValidBackupCity(localStorage.getItem(key));
    if (found) return found;
  }

  // 2. Saved favorites (`noor_saved_locations`) — prefer custom saved town not equal to New Delhi
  try {
    const savedRaw = localStorage.getItem('noor_saved_locations');
    if (savedRaw) {
      const list = JSON.parse(savedRaw);
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item && item.isCustom) {
            const found = tryExtractValidBackupCity(JSON.stringify(item));
            if (found) return found;
          }
        }
      }
    }
  } catch {
    // Ignore parse error
  }

  // 3. Any backup snapshot key in localStorage
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.includes('backup') || k.includes('snapshot')) && k !== LOCATION_BACKUP_KEY) {
        const found = tryExtractValidBackupCity(localStorage.getItem(k));
        if (found) return found;
      }
    }
  } catch {
    // Ignore storage iteration error
  }

  return null;
}

/**
 * One-time repair migration on boot:
 * If saved city equals the default fallback (New Delhi) AND a backup/previous-city
 * exists in localStorage or backup snapshot, restore it.
 * Otherwise, clear the polluted fallback and flag `noor_location_reset_detected`
 * so the UI shows a one-time dismissible card deep-linking to Change City.
 */
export function runOneTimeLocationRepair(): { repaired: boolean; resetDetected: boolean; restoredCity?: string } {
  if (typeof localStorage === 'undefined') {
    return { repaired: false, resetDetected: false };
  }
  try {
    if (localStorage.getItem(LOCATION_REPAIR_DONE_KEY) === '1') {
      return {
        repaired: false,
        resetDetected: localStorage.getItem(LOCATION_RESET_DETECTED_KEY) === '1',
      };
    }

    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(LOCATION_REPAIR_DONE_KEY, '1');
      return { repaired: false, resetDetected: false };
    }

    const parsed = JSON.parse(raw) as Partial<StoredLocationPayload>;
    const name = parsed?.locationName || parsed?.city || '';
    const isAffected =
      isFallbackLocationPayload(parsed) ||
      (parsed?.source !== 'manual' && isNewDelhiFallbackCoords(parsed?.latitude, parsed?.longitude, name)) ||
      (isNewDelhiFallbackCoords(parsed?.latitude, parsed?.longitude, name) && !parsed?.isIpBased && parsed?.source !== 'gps');

    if (!isAffected) {
      // Valid non-fallback city — ensure backup is seeded
      if (typeof parsed?.latitude === 'number' && typeof parsed?.longitude === 'number') {
        if (!localStorage.getItem(LOCATION_BACKUP_KEY)) {
          localStorage.setItem(LOCATION_BACKUP_KEY, raw);
        }
      }
      localStorage.setItem(LOCATION_REPAIR_DONE_KEY, '1');
      return { repaired: false, resetDetected: false };
    }

    const backup = findBackupPreviousCity();
    if (backup) {
      saveAuthoritativeLocation(backup);
      localStorage.setItem(LOCATION_REPAIR_DONE_KEY, '1');
      localStorage.removeItem(LOCATION_RESET_DETECTED_KEY);
      return { repaired: true, resetDetected: false, restoredCity: backup.locationName };
    }

    // No backup available: never silently keep the fallback
    localStorage.removeItem(LOCATION_STORAGE_KEY);
    localStorage.setItem(LOCATION_RESET_DETECTED_KEY, '1');
    localStorage.setItem(LOCATION_REPAIR_DONE_KEY, '1');
    return { repaired: false, resetDetected: true };
  } catch {
    return { repaired: false, resetDetected: false };
  }
}
