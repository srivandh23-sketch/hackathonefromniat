import { haversineKm, toLocalKm, toLatLng } from '../utils/distance.js';
import { getWeatherConvoySpeedKmh } from '../services/weatherService.js';

/**
 * AGENT 4: Compass (Hazard & Route Safety Agent)
 * Evaluates circular hazard intersections and generates geometric clearance detours.
 * IMPORTANT: Without an external routing API, this outputs a geometric prototype corridor,
 * not a verified road-network route. Always verify with local authorities.
 */
export const DEFAULT_CLEARANCE_BUFFER_KM = 0.55;

export const HazardRouteSafetyAgent = {
  name: 'Hazard & Route Safety Agent',

  /**
   * Tests whether planar segment AB intersects circle (C, radiusKm + bufferKm).
   * @param {{x: number, y: number}} A
   * @param {{x: number, y: number}} B
   * @param {{x: number, y: number}} C
   * @param {number} radiusKm
   * @param {number} [bufferKm=0.05]
   */
  segmentIntersectsCircle(A, B, C, radiusKm, bufferKm = 0.05) {
    const abx = B.x - A.x;
    const aby = B.y - A.y;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq < 1e-9) {
      const dist = Math.hypot(C.x - A.x, C.y - A.y);
      return { intersects: dist < radiusKm + bufferKm, closest: A, dist };
    }
    const t = Math.max(0, Math.min(1, ((C.x - A.x) * abx + (C.y - A.y) * aby) / abLenSq));
    const closest = { x: A.x + t * abx, y: A.y + t * aby };
    const dist = Math.hypot(C.x - closest.x, C.y - closest.y);
    return { intersects: dist < radiusKm + bufferKm, closest, dist, t };
  },

  /**
   * Builds geometric detour waypoints around circular hazard zones and estimates ETA
   * using weather-adjusted convoy speed.
   */
  computePrototypeRoute(origin, dest, hazards = [], options = {}) {
    const clearanceBufferKm = options.clearanceBufferKm ?? DEFAULT_CLEARANCE_BUFFER_KM;
    const weatherRisk = options.weatherRisk ?? 'LOW';
    const refLat = (origin.lat + dest.lat) / 2;
    const refLng = (origin.lng + dest.lng) / 2;

    const waypoints = [
      { lat: origin.lat, lng: origin.lng },
      { lat: dest.lat, lng: dest.lng }
    ];
    const avoidedHazards = [];

    for (let pass = 0; pass < 4; pass++) {
      let modified = false;
      for (let i = 0; i < waypoints.length - 1; i++) {
        const A = toLocalKm(waypoints[i], refLat, refLng);
        const B = toLocalKm(waypoints[i + 1], refLat, refLng);

        for (const haz of hazards) {
          const C = toLocalKm(haz, refLat, refLng);
          const hit = this.segmentIntersectsCircle(A, B, C, haz.radiusKm, 0.05);
          if (hit.intersects) {
            const dx = B.x - A.x;
            const dy = B.y - A.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const px = -uy;
            const py = ux;

            const side = ((hit.closest.x - C.x) * px + (hit.closest.y - C.y) * py) >= 0 ? 1 : -1;
            const clearance = haz.radiusKm + clearanceBufferKm;
            const shoulder = haz.radiusKm * 0.72;

            const wBefore = toLatLng({
              x: C.x - ux * shoulder + side * px * clearance,
              y: C.y - uy * shoulder + side * py * clearance
            }, refLat, refLng);
            const wApex = toLatLng({
              x: C.x + side * px * (clearance + 0.15),
              y: C.y + side * py * (clearance + 0.15)
            }, refLat, refLng);
            const wAfter = toLatLng({
              x: C.x + ux * shoulder + side * px * clearance,
              y: C.y + uy * shoulder + side * py * clearance
            }, refLat, refLng);

            waypoints.splice(i + 1, 0, wBefore, wApex, wAfter);
            if (!avoidedHazards.includes(haz.name)) {
              avoidedHazards.push(haz.name);
            }
            modified = true;
            break;
          }
        }
        if (modified) break;
      }
      if (!modified) break;
    }

    let distanceKm = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      distanceKm += haversineKm(waypoints[i].lat, waypoints[i].lng, waypoints[i + 1].lat, waypoints[i + 1].lng);
    }
    distanceKm = Number(distanceKm.toFixed(2));
    const speedKmh = getWeatherConvoySpeedKmh(weatherRisk);
    const etaMin = Math.max(3, Math.round((distanceKm / speedKmh) * 60));

    return {
      waypoints,
      avoidedHazards,
      distanceKm,
      etaMin,
      speedKmh,
      clearanceBufferKm,
      routeTypeLabel: 'Geometric Prototype Route (not a road-network engine)',
      disclaimer: 'Prototype – verify with local authorities'
    };
  },

  /**
   * Computes prototype safety corridors for all nearby candidate suppliers.
   */
  run(request, nearbySuppliers, hazards, weatherRisk) {
    const routesBySupplyId = new Map();
    const allAvoided = new Set();

    nearbySuppliers.forEach((sup) => {
      const route = this.computePrototypeRoute(sup, request, hazards, { weatherRisk });
      route.avoidedHazards.forEach((h) => allAvoided.add(h));
      routesBySupplyId.set(sup.supplyId, route);
    });

    return {
      agent: this.name,
      routesBySupplyId,
      avoidedHazardNames: Array.from(allAvoided),
      summary: allAvoided.size
        ? `Generated geometric detour waypoints avoiding: ${Array.from(allAvoided).join(', ')}.`
        : `Checked ${hazards.length} hazard zone(s); direct corridors clear in prototype.`
    };
  }
};
