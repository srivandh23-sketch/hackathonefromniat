import { haversineKm } from '../utils/distance.js';

/**
 * AGENT 3: Location Finder Agent
 * Computes Haversine distances and filters nearby suppliers & relief centres by radius (5/10/25 km).
 */
export const LocationFinderAgent = {
  name: 'Location Finder Agent',

  findNearby(origin, candidates, radiusKm = 10) {
    return candidates
      .map((item) => ({
        ...item,
        distanceKm: Number(haversineKm(origin.lat, origin.lng, item.lat, item.lng).toFixed(2))
      }))
      .filter((item) => item.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  },

  run(request, supplierCandidates, reliefCentres, radiusKm = 10) {
    const nearbySuppliers = this.findNearby(request, supplierCandidates, radiusKm);
    const nearbyCentres = this.findNearby(request, reliefCentres, radiusKm);

    return {
      agent: this.name,
      radiusKm,
      nearbySuppliers,
      nearbyCentres,
      summary: `Found ${nearbySuppliers.length} matching supplier(s) and ${nearbyCentres.length} relief centre(s) within ${radiusKm} km.`
    };
  }
};
