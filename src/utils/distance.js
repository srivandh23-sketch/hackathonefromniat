/**
 * Geographic distance & local tangent-plane projection helpers.
 */
export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Compute great-circle Haversine distance in kilometers.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function toLocalKm(point, refLat, refLng) {
  const cosLat = Math.cos(toRad(refLat));
  return {
    x: (point.lng - refLng) * 111.32 * cosLat,
    y: (point.lat - refLat) * 110.574
  };
}

export function toLatLng(localKm, refLat, refLng) {
  const cosLat = Math.cos(toRad(refLat));
  return {
    lat: refLat + localKm.y / 110.574,
    lng: refLng + localKm.x / (111.32 * cosLat)
  };
}
