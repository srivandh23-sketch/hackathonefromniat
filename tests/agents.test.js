import { describe, it, expect } from 'vitest';
import { haversineKm, toLocalKm } from '../src/utils/distance.js';
import { hasPermission } from '../src/utils/permissions.js';
import { sanitizeText, clampPositiveInt, isValidLatLng, containsPrivateContactInfo } from '../src/utils/validation.js';
import { reserveStock, releaseStock, getAvailableStock } from '../src/services/inventoryService.js';
import { ORDER_STATUS, transitionDeliveryOrder } from '../src/services/orderService.js';
import { classifyWeatherRisk, fetchWeatherForZone } from '../src/services/weatherService.js';
import { SupplyFinderAgent } from '../src/agents/supplyAgent.js';
import { LocationFinderAgent } from '../src/agents/locationAgent.js';
import { HazardRouteSafetyAgent } from '../src/agents/hazardRouteAgent.js';
import { runOrchestration } from '../src/agents/coordinationAgent.js';

describe('RLS WORKERS Multi-Agent & Logistics Suite', () => {
  it('1. Haversine distance calculations', () => {
    const km = haversineKm(13.0067, 80.2206, 12.9815, 80.2180);
    expect(km).toBeGreaterThan(2.5);
    expect(km).toBeLessThan(3.2);
  });

  it('2. Supply matching computes allocatable and remaining stock', () => {
    const res = SupplyFinderAgent.run(
      { itemKey: 'clothes_kits', category: 'Clothes', qty: 25 },
      [
        { id: 'S-C1', supplierId: 'D1', supplierName: 'Depot 1', supplierArea: 'Guindy', lat: 13, lng: 80.2, itemKey: 'clothes_kits', itemName: 'Clothes', totalStock: 40, reservedStock: 5 },
        { id: 'S-W1', supplierId: 'D1', supplierName: 'Depot 1', supplierArea: 'Guindy', lat: 13, lng: 80.2, itemKey: 'water_packs', itemName: 'Water', totalStock: 90, reservedStock: 0 }
      ]
    );
    expect(res.evaluations.length).toBe(1);
    expect(res.evaluations[0].availableStock).toBe(35);
    expect(res.evaluations[0].allocatableQty).toBe(25);
    expect(res.evaluations[0].remainingAfterAllocation).toBe(10);
    expect(res.hasRegionalShortage).toBe(false);
  });

  it('3. Zero-negative-stock protection', () => {
    const registry = new Set();
    const supply = { id: 'S-1', totalStock: 20, reservedStock: 0 };
    const res = reserveStock(supply, 25, 'ALLOC-1', registry);
    expect(res.ok).toBe(false);
    expect(getAvailableStock(supply)).toBe(20);
  });

  it('4. Duplicate allocation prevention', () => {
    const registry = new Set();
    const supply = { id: 'S-2', totalStock: 30, reservedStock: 0 };
    const first = reserveStock(supply, 10, 'ALLOC-DUP', registry);
    const dup = reserveStock(supply, 10, 'ALLOC-DUP', registry);
    expect(first.ok).toBe(true);
    expect(dup.ok).toBe(false);
    expect(getAvailableStock(supply)).toBe(20);
  });

  it('5. Supply shortage detection', () => {
    const res = SupplyFinderAgent.run(
      { itemKey: 'water_packs', category: 'Water', qty: 40 },
      [{ id: 'S-3', supplierId: 'D1', supplierName: 'D1', supplierArea: 'Guindy', lat: 13, lng: 80, itemKey: 'water_packs', itemName: 'Water', totalStock: 12, reservedStock: 2 }]
    );
    expect(res.hasRegionalShortage).toBe(true);
    expect(res.regionalShortage).toBe(30);
  });

  it('6. Stock release restores availability safely', () => {
    const reg = new Set();
    const sup = { id: 'S-REL', totalStock: 30, reservedStock: 0 };
    reserveStock(sup, 12, 'ALLOC-REL', reg);
    const rel = releaseStock(sup, 12, 'ALLOC-REL', reg);
    expect(rel.ok).toBe(true);
    expect(getAvailableStock(sup)).toBe(30);
    expect(reg.has('ALLOC-REL')).toBe(false);
  });

  it('7. LocationFinderAgent radius filter and nearest sorting', () => {
    const origin = { lat: 13.0, lng: 80.2 };
    const candidates = [
      { id: 'FAR', lat: 13.25, lng: 80.2 },
      { id: 'MID', lat: 13.04, lng: 80.2 },
      { id: 'NEAR', lat: 13.01, lng: 80.2 }
    ];
    const within5 = LocationFinderAgent.findNearby(origin, candidates, 5);
    expect(within5.map((c) => c.id)).toEqual(['NEAR', 'MID']);
  });

  it('8. Weather risk classification and DEMO fallback', async () => {
    expect(classifyWeatherRisk(2, 10)).toBe('LOW');
    expect(classifyWeatherRisk(10, 20)).toBe('MODERATE');
    expect(classifyWeatherRisk(25, 10)).toBe('HIGH');
    const w = await fetchWeatherForZone({ area: 'Velachery', lat: 12.98, lng: 80.21, priority: 'High' }, { forceDemo: true });
    expect(w.isDemo).toBe(true);
    expect(w.riskLevel).toBe('MODERATE');
  });

  it('9. Hazard intersection detection', () => {
    const refLat = 13.0, refLng = 80.23;
    const A = toLocalKm({ lat: 13.0, lng: 80.20 }, refLat, refLng);
    const B = toLocalKm({ lat: 13.0, lng: 80.26 }, refLat, refLng);
    const C = toLocalKm({ lat: 13.0, lng: 80.23 }, refLat, refLng);
    const hit = HazardRouteSafetyAgent.segmentIntersectsCircle(A, B, C, 0.8);
    expect(hit.intersects).toBe(true);
  });

  it('10. Hazard avoidance detour generation & weather speed factor', () => {
    const refLat = 13.0, refLng = 80.23;
    const C = toLocalKm({ lat: 13.0, lng: 80.23 }, refLat, refLng);
    const haz = [{ id: 'H1', name: 'Flood Zone', lat: 13.0, lng: 80.23, radiusKm: 0.8 }];
    const route = HazardRouteSafetyAgent.computePrototypeRoute({ lat: 13.0, lng: 80.20 }, { lat: 13.0, lng: 80.26 }, haz, { weatherRisk: 'HIGH' });
    expect(route.avoidedHazards).toContain('Flood Zone');
    expect(route.speedKmh).toBe(22);
    expect(route.waypoints.length).toBeGreaterThan(2);
    for (let i = 0; i < route.waypoints.length - 1; i++) {
      const A = toLocalKm(route.waypoints[i], refLat, refLng);
      const B = toLocalKm(route.waypoints[i + 1], refLat, refLng);
      expect(HazardRouteSafetyAgent.segmentIntersectsCircle(A, B, C, 0.8, 0).intersects).toBe(false);
    }
  });

  it('11. Priority ranking', async () => {
    const supplies = [
      { id: 'S-LOW', supplierId: 'D1', supplierName: 'Sparse Hub', supplierArea: 'A', lat: 13.001, lng: 80.203, itemKey: 'water_packs', itemName: 'Water', totalStock: 5, reservedStock: 0 },
      { id: 'S-HIGH', supplierId: 'D2', supplierName: 'Full Hub', supplierArea: 'B', lat: 13.007, lng: 80.210, itemKey: 'water_packs', itemName: 'Water', totalStock: 100, reservedStock: 0 }
    ];
    const req = { id: 'R1', itemKey: 'water_packs', itemName: 'Water', category: 'Water', qty: 50, priority: 'High', area: 'Zone', lat: 13.0, lng: 80.2 };
    const orch = await runOrchestration(req, { supplies, reliefCentres: [], hazards: [], radiusKm: 15, forceDemoWeather: true });
    expect(orch.topRecommendation.supplierId).toBe('D2');
    expect(orch.rankedRecommendations[0].score).toBeGreaterThan(orch.rankedRecommendations[1].score);
  });

  it('12. Multi-depot split fulfillment & vehicle capacity matching', async () => {
    const supplies = [
      { id: 'S-A', supplierId: 'D1', supplierName: 'Depot 1', supplierArea: 'A', lat: 13.01, lng: 80.21, itemKey: 'clothes_kits', itemName: 'Clothes', totalStock: 40, reservedStock: 0 },
      { id: 'S-B', supplierId: 'D2', supplierName: 'Depot 2', supplierArea: 'B', lat: 13.02, lng: 80.22, itemKey: 'clothes_kits', itemName: 'Clothes', totalStock: 50, reservedStock: 0 }
    ];
    const vehicles = [
      { id: 'VAN-S', label: 'Small Van', capacityUnits: 30, status: 'Idle' },
      { id: 'TRK-L', label: 'Large Truck', capacityUnits: 100, status: 'Idle' }
    ];
    const req = { id: 'R-SPL', itemKey: 'clothes_kits', itemName: 'Clothes', category: 'Clothes', qty: 80, priority: 'Medium', area: 'Zone', lat: 13.0, lng: 80.2 };
    const orch = await runOrchestration(req, { supplies, vehicles, reliefCentres: [], hazards: [], radiusKm: 15, forceDemoWeather: true });
    expect(orch.splitPlan.needed).toBe(true);
    expect(orch.splitPlan.totalPlannedQty).toBe(80);
    expect(orch.recommendedVehicle.id).toBe('TRK-L');
  });

  it('13. Role permissions, coordinates, sanitization & privacy guard', () => {
    expect(hasPermission('Public', 'confirmOrder')).toBe(false);
    expect(hasPermission('Coordinator', 'confirmOrder')).toBe(true);
    expect(hasPermission('Coordinator', 'manageCentres')).toBe(true);
    expect(hasPermission('Volunteer', 'acceptDeclineOrder')).toBe(true);
    expect(hasPermission('Supplier', 'manageSupplies')).toBe(true);
    expect(sanitizeText('<script>Guindy</script>')).toBe('scriptGuindy/script');
    expect(clampPositiveInt(-5, 1, 1000)).toBeNull();
    expect(isValidLatLng(13.0, 80.2)).toBe(true);
    expect(isValidLatLng(120.0, 80.2)).toBe(false);
    expect(containsPrivateContactInfo('Call 9876543210')).toBe(true);
    expect(containsPrivateContactInfo('user@example.com')).toBe(true);
    expect(containsPrivateContactInfo('Velachery Bus Terminus')).toBe(false);
  });

  it('14. Valid delivery state transitions & fleet status updates', () => {
    const reg = new Set(['ALLOC-9']);
    const sups = [{ id: 'S-9', totalStock: 50, reservedStock: 10 }];
    const vehicles = [{ id: 'VAN-01', status: 'Idle' }];
    const order = { id: 'O-9', allocationId: 'ALLOC-9', supplyId: 'S-9', vehicleId: 'VAN-01', qty: 10, status: ORDER_STATUS.PROPOSED, history: [] };
    expect(transitionDeliveryOrder(order, 'startTransit', 'Volunteer', sups, reg, vehicles).ok).toBe(false);
    expect(transitionDeliveryOrder(order, 'confirm', 'Coordinator', sups, reg, vehicles).ok).toBe(true);
    expect(transitionDeliveryOrder(order, 'accept', 'Volunteer', sups, reg, vehicles).ok).toBe(true);
    expect(transitionDeliveryOrder(order, 'startTransit', 'Volunteer', sups, reg, vehicles).ok).toBe(true);
    expect(vehicles[0].status).toBe('En Route');
    expect(transitionDeliveryOrder(order, 'markDelivered', 'Volunteer', sups, reg, vehicles).ok).toBe(true);
    expect(order.status).toBe(ORDER_STATUS.DELIVERED);
    expect(vehicles[0].status).toBe('Delivered');
    expect(sups[0].totalStock).toBe(40);
  });

  it('15. Full runOrchestration() output', async () => {
    const req = { id: 'R2', itemKey: 'water_packs', itemName: 'Water', category: 'Water', qty: 20, priority: 'Medium', area: 'Zone', lat: 13.0, lng: 80.2 };
    const supplies = [{ id: 'S-A', supplierId: 'DA', supplierName: 'Depot A', supplierArea: 'A', lat: 13.01, lng: 80.21, itemKey: 'water_packs', itemName: 'Water', totalStock: 80, reservedStock: 0 }];
    const out = await runOrchestration(req, { supplies, reliefCentres: [], hazards: [], radiusKm: 10, forceDemoWeather: true });
    expect(out.humanApprovalRequired).toBe(true);
    expect(out.autoDispatch).toBe(false);
    expect(out.explanation).toContain('Chief recommends');
    expect(out.log.length).toBeGreaterThanOrEqual(5);
    expect(out.weatherAssessment.riskLevel).toBeDefined();
  });

  it('16. Compass computeRoadRoute offline fallback preserves hazard clearance', async () => {
    const haz = [{ id: 'H-R', name: 'Canal Flood', lat: 13.0, lng: 80.23, radiusKm: 0.7 }];
    const route = await HazardRouteSafetyAgent.computeRoadRoute(
      { lat: 13.0, lng: 80.20 },
      { lat: 13.0, lng: 80.26 },
      haz,
      { offlineOnly: true, weatherRisk: 'MODERATE' }
    );
    expect(route.routeSource).toBe('Geometric Prototype');
    expect(route.avoidedHazards).toContain('Canal Flood');
    expect(route.speedKmh).toBe(28);
  });
});
