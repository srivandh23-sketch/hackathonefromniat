import { haversineKm, toLocalKm } from './distance.js';
import { hasPermission } from './permissions.js';
import { sanitizeText, isValidLatLng, containsPrivateContactInfo } from './validation.js';
import { reserveStock, releaseStock, getAvailableStock } from '../services/inventoryService.js';
import { ORDER_STATUS, transitionDeliveryOrder } from '../services/orderService.js';
import { classifyWeatherRisk, fetchWeatherForZone } from '../services/weatherService.js';
import { SupplyFinderAgent } from '../agents/supplyAgent.js';
import { LocationFinderAgent } from '../agents/locationAgent.js';
import { HazardRouteSafetyAgent } from '../agents/hazardRouteAgent.js';
import { runOrchestration } from '../agents/coordinationAgent.js';

/**
 * Shared 15-case automated verification suite executed live in browser (Account & Tests tab)
 * and mirrored in tests/agents.test.js.
 */
export async function executeAllAutomatedTests() {
  const results = [];
  const check = (name, expected, actual, pass) => results.push({ name, expected, actual, pass: Boolean(pass) });

  // 1. Haversine distance
  const distKm = haversineKm(13.0067, 80.2206, 12.9815, 80.2180);
  check(
    '1. Haversine distance calculation',
    'Between 2.5 km and 3.2 km',
    `${distKm.toFixed(2)} km`,
    distKm > 2.5 && distKm < 3.2
  );

  // 2. Supply matching
  const matchRes = SupplyFinderAgent.run(
    { itemKey: 'clothes_kits', category: 'Clothes', qty: 25 },
    [{ id: 'S-C1', supplierId: 'D1', supplierName: 'Depot 1', supplierArea: 'Guindy', lat: 13, lng: 80.2, itemKey: 'clothes_kits', itemName: 'Clothes', totalStock: 40, reservedStock: 5 }]
  );
  check(
    '2. Supply matching & remaining stock',
    'allocatableQty=25, remaining=10',
    `alloc=${matchRes.evaluations[0]?.allocatableQty}, rem=${matchRes.evaluations[0]?.remainingAfterAllocation}`,
    matchRes.evaluations[0]?.allocatableQty === 25 && matchRes.evaluations[0]?.remainingAfterAllocation === 10
  );

  // 3. Zero-negative-stock protection
  const registry = new Set();
  const supA = { id: 'S-T1', totalStock: 20, reservedStock: 0 };
  const overRes = reserveStock(supA, 25, 'ALLOC-OVER', registry);
  const availAfter = getAvailableStock(supA);
  check(
    '3. Zero-negative-stock protection',
    'Over-reservation rejected, available stays >= 0',
    `ok=${overRes.ok}, avail=${availAfter}`,
    overRes.ok === false && availAfter === 20
  );

  // 4. Duplicate allocation prevention
  const r1 = reserveStock(supA, 10, 'ALLOC-DUP-1', registry);
  const r2 = reserveStock(supA, 5, 'ALLOC-DUP-1', registry);
  check(
    '4. Duplicate allocation prevention',
    'First succeeds, duplicate allocationId blocked',
    `first=${r1.ok}, dup=${r2.ok}`,
    r1.ok === true && r2.ok === false && getAvailableStock(supA) === 10
  );

  // 5. Supply shortage detection
  const shortageRes = SupplyFinderAgent.run(
    { itemKey: 'water_packs', category: 'Water', qty: 40 },
    [{ id: 'S-T2', supplierId: 'D1', supplierName: 'D1', supplierArea: 'A', lat: 13, lng: 80, itemKey: 'water_packs', itemName: 'Water', totalStock: 12, reservedStock: 2 }]
  );
  check(
    '5. Supply shortage detection',
    'hasRegionalShortage=true, regionalShortage=30',
    `shortage=${shortageRes.hasRegionalShortage}, units=${shortageRes.regionalShortage}`,
    shortageRes.hasRegionalShortage === true && shortageRes.regionalShortage === 30
  );

  // 6. Stock release restores availability
  const relRes = releaseStock(supA, 10, 'ALLOC-DUP-1', registry);
  check(
    '6. Stock release restores availability',
    'Release succeeds & available returns to 20',
    `ok=${relRes.ok}, avail=${getAvailableStock(supA)}`,
    relRes.ok === true && getAvailableStock(supA) === 20
  );

  // 7. LocationFinderAgent radius filter & sort
  const nearby = LocationFinderAgent.findNearby(
    { lat: 13.0, lng: 80.2 },
    [{ id: 'FAR', lat: 13.25, lng: 80.2 }, { id: 'NEAR', lat: 13.01, lng: 80.2 }],
    5
  );
  check(
    '7. LocationFinderAgent 5 km radius filter',
    'Only NEAR returned within 5 km',
    `count=${nearby.length}, id=${nearby[0]?.id}`,
    nearby.length === 1 && nearby[0].id === 'NEAR'
  );

  // 8. Weather risk classification & DEMO fallback
  const wDemo = await fetchWeatherForZone({ area: 'Velachery', lat: 12.98, lng: 80.21, priority: 'High' }, { forceDemo: true });
  check(
    '8. Weather risk classification & DEMO fallback',
    'HIGH>=20mm, MODERATE on demo high zone',
    `high=${classifyWeatherRisk(25, 10)}, demo=${wDemo.isDemo}/${wDemo.riskLevel}`,
    classifyWeatherRisk(25, 10) === 'HIGH' && wDemo.isDemo === true && wDemo.riskLevel === 'MODERATE'
  );

  // 9. Hazard intersection detection
  const refLat = 13.00, refLng = 80.23;
  const A = toLocalKm({ lat: 13.00, lng: 80.20 }, refLat, refLng);
  const B = toLocalKm({ lat: 13.00, lng: 80.26 }, refLat, refLng);
  const C = toLocalKm({ lat: 13.00, lng: 80.23 }, refLat, refLng);
  const hit = HazardRouteSafetyAgent.segmentIntersectsCircle(A, B, C, 0.8);
  check(
    '9. Hazard intersection detection',
    'intersects=true for corridor crossing hazard centre',
    `intersects=${hit.intersects}, dist=${hit.dist.toFixed(2)} km`,
    hit.intersects === true
  );

  // 10. Hazard avoidance detour generation & weather speed
  const haz = [{ id: 'H-T', name: 'Flood Corridor', lat: 13.00, lng: 80.23, radiusKm: 0.8 }];
  const route = HazardRouteSafetyAgent.computePrototypeRoute({ lat: 13.00, lng: 80.20 }, { lat: 13.00, lng: 80.26 }, haz, { weatherRisk: 'HIGH' });
  let allClear = true;
  for (let i = 0; i < route.waypoints.length - 1; i++) {
    const pA = toLocalKm(route.waypoints[i], refLat, refLng);
    const pB = toLocalKm(route.waypoints[i + 1], refLat, refLng);
    const segHit = HazardRouteSafetyAgent.segmentIntersectsCircle(pA, pB, C, 0.8, 0);
    if (segHit.intersects) allClear = false;
  }
  check(
    '10. Hazard detour & weather convoy speed',
    'Detour clears hazard & HIGH weather caps speed at 22 km/h',
    `clear=${allClear}, speed=${route.speedKmh}, avoided=${route.avoidedHazards.join(',')}`,
    route.waypoints.length > 2 && allClear && route.speedKmh === 22 && route.avoidedHazards.includes('Flood Corridor')
  );

  // 11. Priority ranking
  const rankSupplies = [
    { id: 'S-LOW', supplierId: 'D-LOW', supplierName: 'Sparse Hub', supplierArea: 'A', lat: 13.001, lng: 80.203, itemKey: 'water_packs', itemName: 'Water', totalStock: 5, reservedStock: 0 },
    { id: 'S-HIGH', supplierId: 'D-HIGH', supplierName: 'Full Hub', supplierArea: 'B', lat: 13.007, lng: 80.210, itemKey: 'water_packs', itemName: 'Water', totalStock: 100, reservedStock: 0 }
  ];
  const reqTest = { id: 'R-T', itemKey: 'water_packs', itemName: 'Water', category: 'Water', qty: 50, priority: 'High', area: 'Test Area', lat: 13.000, lng: 80.200 };
  const orch = await runOrchestration(reqTest, { supplies: rankSupplies, reliefCentres: [], hazards: [], radiusKm: 15, forceDemoWeather: true });
  check(
    '11. Priority ranking',
    'Well-stocked Full Hub outranks Sparse Hub',
    `top=${orch.topRecommendation?.supplierName} (${orch.topRecommendation?.score})`,
    orch.topRecommendation?.supplierId === 'D-HIGH' && orch.rankedRecommendations[0].score > orch.rankedRecommendations[1].score
  );

  // 12. Multi-depot split fulfillment & vehicle capacity match
  const splitOrch = await runOrchestration(
    { id: 'R-SP', itemKey: 'clothes_kits', itemName: 'Clothes', category: 'Clothes', qty: 80, priority: 'Medium', area: 'Zone', lat: 13.0, lng: 80.2 },
    {
      supplies: [
        { id: 'SA', supplierId: 'DA', supplierName: 'Depot A', supplierArea: 'A', lat: 13.01, lng: 80.21, itemKey: 'clothes_kits', itemName: 'Clothes', totalStock: 40, reservedStock: 0 },
        { id: 'SB', supplierId: 'DB', supplierName: 'Depot B', supplierArea: 'B', lat: 13.02, lng: 80.22, itemKey: 'clothes_kits', itemName: 'Clothes', totalStock: 50, reservedStock: 0 }
      ],
      vehicles: [{ id: 'V-S', label: 'Van', capacityUnits: 30, status: 'Idle' }, { id: 'T-L', label: 'Truck', capacityUnits: 100, status: 'Idle' }],
      reliefCentres: [],
      hazards: [],
      radiusKm: 15,
      forceDemoWeather: true
    }
  );
  check(
    '12. Multi-depot split & vehicle capacity fit',
    'splitPlan=80u across 2 depots, vehicle=T-L',
    `planned=${splitOrch.splitPlan?.totalPlannedQty}, veh=${splitOrch.recommendedVehicle?.id}`,
    splitOrch.splitPlan?.needed === true && splitOrch.splitPlan?.totalPlannedQty === 80 && splitOrch.recommendedVehicle?.id === 'T-L'
  );

  // 13. RBAC, coordinates, sanitization & privacy guard
  const pubConfirm = hasPermission('Public', 'confirmOrder');
  const coordConfirm = hasPermission('Coordinator', 'confirmOrder');
  const piiBlocked = containsPrivateContactInfo('Call 9876543210') && !containsPrivateContactInfo('Velachery Gate');
  const coordsOk = isValidLatLng(13.0, 80.2) && !isValidLatLng(150, 80.2);
  check(
    '13. RBAC, coordinates & PII privacy guard',
    'Public blocked, PII detected, invalid lat rejected',
    `pub=${pubConfirm}, coord=${coordConfirm}, pii=${piiBlocked}, coords=${coordsOk}`,
    pubConfirm === false && coordConfirm === true && sanitizeText('<Guindy>') === 'Guindy' && piiBlocked && coordsOk
  );

  // 14. Valid delivery state transitions & vehicle status
  const testReg = new Set(['ALLOC-ORD-T']);
  const testSup = [{ id: 'S-ORD', totalStock: 50, reservedStock: 10 }];
  const testVehicles = [{ id: 'VAN-T', status: 'Idle' }];
  const testOrder = { id: 'ORD-T', allocationId: 'ALLOC-ORD-T', supplyId: 'S-ORD', vehicleId: 'VAN-T', qty: 10, status: ORDER_STATUS.PROPOSED, history: [] };
  const invalidSkip = transitionDeliveryOrder(testOrder, 'startTransit', 'Volunteer', testSup, testReg, testVehicles);
  const tConfirm = transitionDeliveryOrder(testOrder, 'confirm', 'Coordinator', testSup, testReg, testVehicles);
  const tAccept = transitionDeliveryOrder(testOrder, 'accept', 'Volunteer', testSup, testReg, testVehicles);
  const tTransit = transitionDeliveryOrder(testOrder, 'startTransit', 'Volunteer', testSup, testReg, testVehicles);
  const tDeliver = transitionDeliveryOrder(testOrder, 'markDelivered', 'Volunteer', testSup, testReg, testVehicles);
  check(
    '14. Valid delivery state transitions',
    'Skip blocked; transitions reach DELIVERED & commit stock',
    `skipOk=${invalidSkip.ok}, final=${testOrder.status}, vehicle=${testVehicles[0].status}`,
    invalidSkip.ok === false && tConfirm.ok && tAccept.ok && tTransit.ok && tDeliver.ok && testOrder.status === ORDER_STATUS.DELIVERED && testVehicles[0].status === 'Delivered' && testSup[0].totalStock === 40
  );

  // 15. Full runOrchestration() output
  check(
    '15. Full runOrchestration() output',
    'Includes explanation, weather, supply, location, route, humanApprovalRequired=true, autoDispatch=false',
    `log=${orch.log.length}, humanApproval=${orch.humanApprovalRequired}, autoDispatch=${orch.autoDispatch}`,
    Boolean(orch.explanation && orch.weatherAssessment && orch.supplyAssessment && orch.locationAssessment && orch.routeAssessment && orch.humanApprovalRequired === true && orch.autoDispatch === false && orch.log.length >= 5)
  );

  // 16. Compass async road-route offline fallback + hazard clearance
  const roadFallback = await HazardRouteSafetyAgent.computeRoadRoute(
    { lat: 13.0, lng: 80.20 },
    { lat: 13.0, lng: 80.26 },
    [{ id: 'H-R', name: 'Canal Flood', lat: 13.0, lng: 80.23, radiusKm: 0.7 }],
    { offlineOnly: true, weatherRisk: 'MODERATE' }
  );
  check(
    '16. Compass road-route offline fallback',
    'Falls back cleanly to Geometric Prototype & avoids Canal Flood at 28 km/h',
    `src=${roadFallback.routeSource}, speed=${roadFallback.speedKmh}, avoided=${roadFallback.avoidedHazards.join(',')}`,
    roadFallback.routeSource === 'Geometric Prototype' && roadFallback.speedKmh === 28 && roadFallback.avoidedHazards.includes('Canal Flood')
  );

  return results;
}
