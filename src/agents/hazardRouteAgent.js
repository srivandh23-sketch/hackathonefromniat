import { haversineKm, toLocalKm, toLatLng } from '../utils/distance.js';
import { getWeatherConvoySpeedKmh } from '../services/weatherService.js';

/**
 * AGENT 4: Compass (Hazard & Route Safety Agent)
 * Evaluates circular hazard intersections, queries optional OSRM road-network routing
 * when online, and generates geometric clearance detours around blocked corridors.
 */
export const DEFAULT_CLEARANCE_BUFFER_KM = 0.55;

function getRoutingBaseUrl() {
  const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};
  return env.VITE_ROUTING_API_URL || 'https://router.project-osrm.org/route/v1/driving';
}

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
   * Inserts geometric clearance detour waypoints around any hazard circle intersected by waypoints.
   * @param {Array<{lat: number, lng: number}>} initialWaypoints
   * @param {Array} hazards
   * @param {number} clearanceBufferKm
   */
  applyHazardDetours(initialWaypoints, hazards = [], clearanceBufferKm = DEFAULT_CLEARANCE_BUFFER_KM) {
    const waypoints = initialWaypoints.map((w) => ({ lat: w.lat, lng: w.lng }));
    const refLat = (waypoints[0].lat + waypoints[waypoints.length - 1].lat) / 2;
    const refLng = (waypoints[0].lng + waypoints[waypoints.length - 1].lng) / 2;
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

    return { waypoints, avoidedHazards };
  },

  /**
   * Synchronous geometric corridor route around hazard zones (also used as offline fallback).
   */
  computePrototypeRoute(origin, dest, hazards = [], options = {}) {
    const clearanceBufferKm = options.clearanceBufferKm ?? DEFAULT_CLEARANCE_BUFFER_KM;
    const weatherRisk = options.weatherRisk ?? 'LOW';
    const base = [
      { lat: origin.lat, lng: origin.lng },
      { lat: dest.lat, lng: dest.lng }
    ];
    const { waypoints, avoidedHazards } = this.applyHazardDetours(base, hazards, clearanceBufferKm);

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
      routeSource: 'Geometric Prototype',
      routeTypeLabel: 'Geometric Prototype Route (offline fallback)',
      disclaimer: 'Prototype – verify with local authorities'
    };
  },

  /**
   * Attempts real road-network routing via OSRM (or VITE_ROUTING_API_URL), applies hazard detours,
   * and falls back cleanly to geometric prototype routing when offline.
   */
  async computeRoadRoute(origin, dest, hazards = [], options = {}) {
    if (options.offlineOnly) {
      return this.computePrototypeRoute(origin, dest, hazards, options);
    }
    const weatherRisk = options.weatherRisk ?? 'LOW';
    const clearanceBufferKm = options.clearanceBufferKm ?? DEFAULT_CLEARANCE_BUFFER_KM;
    const speedKmh = getWeatherConvoySpeedKmh(weatherRisk);

    try {
      const base = getRoutingBaseUrl();
      const url = `${base}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(url, { signal: controller.signal, referrerPolicy: 'no-referrer' });
      clearTimeout(timer);

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const coords = json?.routes?.[0]?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) {
        throw new Error('Empty road geometry');
      }

      // Downsample dense OSRM road coordinates to keep UI & detour passes fast
      const step = Math.max(1, Math.floor(coords.length / 28));
      const sampled = coords
        .filter((_, idx) => idx === 0 || idx === coords.length - 1 || idx % step === 0)
        .map(([lng, lat]) => ({ lat, lng }));

      const { waypoints, avoidedHazards } = this.applyHazardDetours(sampled, hazards, clearanceBufferKm);
      let distanceKm = Number(((json.routes[0].distance || 0) / 1000).toFixed(2));
      if (!distanceKm || avoidedHazards.length > 0) {
        distanceKm = 0;
        for (let i = 0; i < waypoints.length - 1; i++) {
          distanceKm += haversineKm(waypoints[i].lat, waypoints[i].lng, waypoints[i + 1].lat, waypoints[i + 1].lng);
        }
        distanceKm = Number(distanceKm.toFixed(2));
      }
      const etaMin = Math.max(3, Math.round((distanceKm / speedKmh) * 60));

      return {
        waypoints,
        avoidedHazards,
        distanceKm,
        etaMin,
        speedKmh,
        clearanceBufferKm,
        routeSource: 'OSRM Road Network',
        routeTypeLabel: avoidedHazards.length
          ? 'OSRM Road Route + Hazard Detour'
          : 'OSRM Road-Network Route',
        disclaimer: 'Prototype – verify with local authorities'
      };
    } catch {
      return this.computePrototypeRoute(origin, dest, hazards, options);
    }
  },

  /** Synchronous corridor evaluation across candidate suppliers. */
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
        ? `Generated detour waypoints avoiding: ${Array.from(allAvoided).join(', ')}.`
        : `Checked ${hazards.length} hazard zone(s); corridors clear in prototype.`
    };
  },

  /** Async road-network + hazard evaluation used by Chief orchestration. */
  async runAsync(request, nearbySuppliers, hazards, weatherRisk, offlineOnly = false) {
    const routesBySupplyId = new Map();
    const allAvoided = new Set();
    let usedOsrm = false;

    const routes = await Promise.all(
      nearbySuppliers.map((sup) =>
        this.computeRoadRoute(sup, request, hazards, { weatherRisk, offlineOnly })
      )
    );

    nearbySuppliers.forEach((sup, idx) => {
      const route = routes[idx];
      if (route.routeSource === 'OSRM Road Network') usedOsrm = true;
      route.avoidedHazards.forEach((h) => allAvoided.add(h));
      routesBySupplyId.set(sup.supplyId, route);
    });

    const modeNote = usedOsrm ? 'OSRM road network' : 'geometric fallback';
    return {
      agent: this.name,
      routesBySupplyId,
      avoidedHazardNames: Array.from(allAvoided),
      summary: allAvoided.size
        ? `Evaluated via ${modeNote}; avoided hazards: ${Array.from(allAvoided).join(', ')}.`
        : `Checked ${hazards.length} hazard zone(s) via ${modeNote}; corridors clear.`
    };
  }
};
