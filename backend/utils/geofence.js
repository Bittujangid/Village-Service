// Default Gram Panchayat Sahari center coordinates and geofence radius.
// Environment variables override these defaults in production if needed.
const DEFAULT_VILLAGE_CENTER_LAT = 27.299563;
const DEFAULT_VILLAGE_CENTER_LNG = 76.935777;
const DEFAULT_VILLAGE_RADIUS_KM = 4;

// Mean radius of the Earth in kilometers (used by the Haversine formula).
const EARTH_RADIUS_KM = 6371;

// Read a numeric environment variable, falling back to a default if missing or invalid.
const readEnvNumber = (envValue, fallbackValue) => {
  if (envValue === undefined || envValue === null || String(envValue).trim() === '') {
    return fallbackValue;
  }

  const parsed = Number(envValue);
  if (!Number.isFinite(parsed)) {
    return fallbackValue;
  }

  return parsed;
};

// Return the active village geofence center and radius from environment variables or defaults.
const getGeofenceConfig = () => {
  let centerLat = readEnvNumber(process.env.VILLAGE_CENTER_LAT, DEFAULT_VILLAGE_CENTER_LAT);
  if (centerLat < -90 || centerLat > 90) {
    centerLat = DEFAULT_VILLAGE_CENTER_LAT;
  }

  let centerLng = readEnvNumber(process.env.VILLAGE_CENTER_LNG, DEFAULT_VILLAGE_CENTER_LNG);
  if (centerLng < -180 || centerLng > 180) {
    centerLng = DEFAULT_VILLAGE_CENTER_LNG;
  }

  let radiusKm = readEnvNumber(process.env.VILLAGE_RADIUS_KM, DEFAULT_VILLAGE_RADIUS_KM);
  if (radiusKm <= 0) {
    radiusKm = DEFAULT_VILLAGE_RADIUS_KM;
  }

  return {
    centerLat,
    centerLng,
    radiusKm
  };
};

// Convert angle degrees to radians (trigonometric functions in JavaScript expect radians).
const toRadians = (degrees) => {
  return (degrees * Math.PI) / 180;
};

/**
 * Calculate the straight-line surface distance (in km) between two GPS points
 * using the Haversine formula, which accounts for the curvature of the Earth.
 */
const calculateHaversineDistanceKm = (lat1, lng1, lat2, lng2) => {
  // Difference between the two points in radians
  const deltaLat = toRadians(lat2 - lat1);
  const deltaLng = toRadians(lng2 - lng1);

  const startLatRad = toRadians(lat1);
  const endLatRad = toRadians(lat2);

  // "a" is the square of half the chord length between the two points on a unit sphere
  const sinHalfLat = Math.sin(deltaLat / 2);
  const sinHalfLng = Math.sin(deltaLng / 2);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(startLatRad) * Math.cos(endLatRad) * sinHalfLng * sinHalfLng;

  // "c" is the angular distance in radians along the Earth's surface
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_KM * c;
};

// Safely parse an optional coordinate from FormData (string) or JSON (number/string).
const parseCoordinate = (rawValue, min, max) => {
  if (rawValue === undefined || rawValue === null) {
    return { provided: false, isValid: true, value: null };
  }

  const trimmed = String(rawValue).trim();
  if (trimmed === '') {
    return { provided: false, isValid: true, value: null };
  }

  const numericValue = Number(trimmed);
  if (!Number.isFinite(numericValue) || numericValue < min || numericValue > max) {
    return { provided: true, isValid: false, value: null };
  }

  return { provided: true, isValid: true, value: numericValue };
};

/**
 * Validate submitted latitude/longitude and calculate the geofence result on the server.
 * Never trusts client-sent distance or status flags.
 */
const evaluateComplaintLocation = (rawLatitude, rawLongitude) => {
  const latResult = parseCoordinate(rawLatitude, -90, 90);
  const lngResult = parseCoordinate(rawLongitude, -180, 180);

  // Case 1: Neither coordinate was sent (e.g. GPS denied or unavailable) — still allow submission
  if (!latResult.provided && !lngResult.provided) {
    return {
      isValid: true,
      location: {
        latitude: null,
        longitude: null,
        distanceKm: null,
        isOutsideVillage: false,
        status: 'unavailable'
      }
    };
  }

  // Case 2: Only one coordinate was provided (incomplete GPS pair)
  if (latResult.provided !== lngResult.provided) {
    return {
      isValid: false,
      errorMessage:
        'कृपया अक्षांश (latitude) और देशांतर (longitude) दोनों मान भेजें (Both latitude and longitude are required when providing location)'
    };
  }

  // Case 3: Out-of-range or non-numeric latitude/longitude
  if (!latResult.isValid || !lngResult.isValid) {
    return {
      isValid: false,
      errorMessage:
        'अमान्य GPS लोकेशन निर्देशांक (Invalid GPS coordinates: latitude must be -90 to 90 and longitude -180 to 180)'
    };
  }

  // Case 4: Valid coordinates — compute distance from village center on the backend
  const config = getGeofenceConfig();
  const rawDistanceKm = calculateHaversineDistanceKm(
    config.centerLat,
    config.centerLng,
    latResult.value,
    lngResult.value
  );

  // Round to 2 decimal places for clean storage and consistent threshold comparison
  const distanceKm = Math.round(rawDistanceKm * 100) / 100;

  let isOutsideVillage = false;
  let status = 'verified';

  if (distanceKm >= config.radiusKm) {
    isOutsideVillage = true;
    status = 'outside';
  }

  return {
    isValid: true,
    location: {
      latitude: latResult.value,
      longitude: lngResult.value,
      distanceKm,
      isOutsideVillage,
      status
    }
  };
};

module.exports = {
  getGeofenceConfig,
  calculateHaversineDistanceKm,
  evaluateComplaintLocation
};
