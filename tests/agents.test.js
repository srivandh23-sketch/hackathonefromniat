import { describe, it, expect } from 'vitest';
import { haversineKm, toLocalKm } from '../src/utils/distance.js';
import { hasPermission } from '../src/utils/permissions.js';
import { sanitizeText, clampPositiveInt } from '../src/utils/validation.js';
import { reserveStock, getAvailableStock } from '../src/services/inventoryService.js';
import { ORDER_STATUS, transitionDeliveryOrder } from '../src/services/orderService.js';
import { SupplyFinderAgent } from '../src/agents/supplyAgent.js';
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

  it('6. Hazard intersection detection', () => {
    const refLat = 13.0, refLng = 80.23;
    const A = toLocalKm({ lat: 13.0, lng: 80.20 }, refLat, refLng);
    const B = toLocalKm({ lat: 13.0, lng: 80.26 }, refLat, refLng);
    const C = toLocalKm({ lat: 13.0, lng: 80.23 }, refLat, refLng);
    const hit = HazardRouteSafetyAgent.segmentIntersectsCircle(A, B, C, 0.8);
    expect(hit.intersects).toBe(true);
  });

  it('7. Hazard avoidance detour generation', () => {
    const refLat = 13.0, refLng = 80.23;
    const C = toLocalKm({ lat: 13.0, lng: 80.23 }, refLat, refLng);
    const haz = [{ id: 'H1', name: 'Flood Zone', lat: 13.0, lng: 80.23, radiusKm: 0.8 }];
    const route = HazardRouteSafetyAgent.computePrototypeRoute({ lat: 13.0, lng: 80.20 }, { lat: 13.0, lng: 80.26 }, haz);
    expect(route.avoidedHazards).toContain('Flood Zone');
    expect(route.waypoints.length).toBeGreaterThan(2);
    for (let i = 0; i < route.waypoints.length - 1; i++) {
      const A = toLocalKm(route.waypoints[i], refLat, refLng);
      const B = toLocalKm(route.waypoints[i + 1], refLat, refLng);
      expect(HazardRouteSafetyAgent.segmentIntersectsCircle(A, B, C, 0.8, 0).intersects).toBe(false);
    }
  });

  it('8. Priority ranking', async () => {
    const supplies = [
      { id: 'S-LOW', supplierId: 'D1', supplierName: 'Sparse Hub', supplierArea: 'A', lat: 13.001, lng: 80.203, itemKey: 'water_packs', itemName: 'Water', totalStock: 5, reservedStock: 0 },
      { id: 'S-HIGH', supplierId: 'D2', supplierName: 'Full Hub', supplierArea: 'B', lat: 13.007, lng: 80.210, itemKey: 'water_packs', itemName: 'Water', totalStock: 100, reservedStock: 0 }
    ];
    const req = { id: 'R1', itemKey: 'water_packs', itemName: 'Water', category: 'Water', qty: 50, priority: 'High', area: 'Zone', lat: 13.0, lng: 80.2 };
    const orch = await runOrchestration(req, { supplies, reliefCentres: [], hazards: [], radiusKm: 15, forceDemoWeather: true });
    expect(orch.topRecommendation.supplierId).toBe('D2');
    expect(orch.rankedRecommendations[0].score).toBeGreaterThan(orch.rankedRecommendations[1].score);
  });

  it('9. Role-based action permissions & input sanitization', () => {
    expect(hasPermission('Public', 'confirmOrder')).toBe(false);
    expect(hasPermission('Coordinator', 'confirmOrder')).toBe(true);
    expect(hasPermission('Coordinator', 'manageCentres')).toBe(true);
    expect(hasPermission('Volunteer', 'acceptDeclineOrder')).toBe(true);
    expect(hasPermission('Supplier', 'manageSupplies')).toBe(true);
    expect(sanitizeText('<script>alert(1)</script>Guindy')).toBe('scriptalert(1)/scriptGuindy');
    expect(clampPositiveInt(-5, 1, 1000)).toBeNull();
  });

  it('10. Valid delivery state transitions & fleet status updates', () => {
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

  it('11. Full runOrchestration() output', async () => {
    const req = { id: 'R2', itemKey: 'water_packs', itemName: 'Water', category: 'Water', qty: 20, priority: 'Medium', area: 'Zone', lat: 13.0, lng: 80.2 };
    const supplies = [{ id: 'S-A', supplierId: 'DA', supplierName: 'Depot A', supplierArea: 'A', lat: 13.01, lng: 80.21, itemKey: 'water_packs', itemName: 'Water', totalStock: 80, reservedStock: 0 }];
    const out = await runOrchestration(req, { supplies, reliefCentres: [], hazards: [], radiusKm: 10, forceDemoWeather: true });
    expect(out.humanApprovalRequired).toBe(true);
    expect(out.autoDispatch).toBe(false);
    expect(out.explanation).toContain('Chief recommends');
    expect(out.log.length).toBeGreaterThanOrEqual(5);
    expect(out.weatherAssessment.riskLevel).toBeDefined();
  });
});
