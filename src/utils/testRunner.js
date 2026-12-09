import { haversineKm, toLocalKm } from './distance.js';
import { hasPermission } from './permissions.js';
import { sanitizeText } from './validation.js';
import { reserveStock, getAvailableStock } from '../services/inventoryService.js';
import { ORDER_STATUS, transitionDeliveryOrder } from '../services/orderService.js';
import { SupplyFinderAgent } from '../agents/supplyAgent.js';
import { HazardRouteSafetyAgent } from '../agents/hazardRouteAgent.js';
import { runOrchestration } from '../agents/coordinationAgent.js';

/**
 * Shared automated test suite executed live in browser (Account & Tests tab) and mirrored in tests/agents.test.js.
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

  // 6. Hazard intersection detection
  const refLat = 13.00, refLng = 80.23;
  const A = toLocalKm({ lat: 13.00, lng: 80.20 }, refLat, refLng);
  const B = toLocalKm({ lat: 13.00, lng: 80.26 }, refLat, refLng);
  const C = toLocalKm({ lat: 13.00, lng: 80.23 }, refLat, refLng);
  const hit = HazardRouteSafetyAgent.segmentIntersectsCircle(A, B, C, 0.8);
  check(
    '6. Hazard intersection detection',
    'intersects=true for corridor crossing hazard centre',
    `intersects=${hit.intersects}, dist=${hit.dist.toFixed(2)} km`,
    hit.intersects === true
  );

  // 7. Hazard avoidance detour generation
  const haz = [{ id: 'H-T', name: 'Flood Corridor', lat: 13.00, lng: 80.23, radiusKm: 0.8 }];
  const route = HazardRouteSafetyAgent.computePrototypeRoute({ lat: 13.00, lng: 80.20 }, { lat: 13.00, lng: 80.26 }, haz);
  let allClear = true;
  for (let i = 0; i < route.waypoints.length - 1; i++) {
    const pA = toLocalKm(route.waypoints[i], refLat, refLng);
    const pB = toLocalKm(route.waypoints[i + 1], refLat, refLng);
    const segHit = HazardRouteSafetyAgent.segmentIntersectsCircle(pA, pB, C, 0.8, 0);
    if (segHit.intersects) allClear = false;
  }
  check(
    '7. Hazard avoidance detour generation',
    'Detour waypoints clear hazard circle & name avoided',
    `waypoints=${route.waypoints.length}, clear=${allClear}, avoided=${route.avoidedHazards.join(',')}`,
    route.waypoints.length > 2 && allClear && route.avoidedHazards.includes('Flood Corridor')
  );

  // 8. Priority ranking
  const rankSupplies = [
    { id: 'S-LOW', supplierId: 'D-LOW', supplierName: 'Sparse Hub', supplierArea: 'A', lat: 13.001, lng: 80.203, itemKey: 'water_packs', itemName: 'Water', totalStock: 5, reservedStock: 0 },
    { id: 'S-HIGH', supplierId: 'D-HIGH', supplierName: 'Full Hub', supplierArea: 'B', lat: 13.007, lng: 80.210, itemKey: 'water_packs', itemName: 'Water', totalStock: 100, reservedStock: 0 }
  ];
  const reqTest = { id: 'R-T', itemKey: 'water_packs', itemName: 'Water', category: 'Water', qty: 50, priority: 'High', area: 'Test Area', lat: 13.000, lng: 80.200 };
  const orch = await runOrchestration(reqTest, { supplies: rankSupplies, reliefCentres: [], hazards: [], radiusKm: 15, forceDemoWeather: true });
  check(
    '8. Priority ranking',
    'Well-stocked Full Hub outranks Sparse Hub',
    `top=${orch.topRecommendation?.supplierName} (${orch.topRecommendation?.score})`,
    orch.topRecommendation?.supplierId === 'D-HIGH' && orch.rankedRecommendations[0].score > orch.rankedRecommendations[1].score
  );

  // 9. Role-based action permissions & sanitization
  const pubConfirm = hasPermission('Public', 'confirmOrder');
  const coordConfirm = hasPermission('Coordinator', 'confirmOrder');
  const volAccept = hasPermission('Volunteer', 'acceptDeclineOrder');
  const supStock = hasPermission('Supplier', 'manageSupplies');
  const cleanStr = sanitizeText('<Guindy>');
  check(
    '9. RBAC permissions & sanitization',
    'Public blocked, roles allowed, brackets stripped',
    `pub=${pubConfirm}, coord=${coordConfirm}, clean=${cleanStr}`,
    pubConfirm === false && coordConfirm === true && volAccept === true && supStock === true && cleanStr === 'Guindy'
  );

  // 10. Valid delivery state transitions & vehicle status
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
    '10. Valid delivery state transitions',
    'Skip blocked; transitions reach DELIVERED & commit stock',
    `skipOk=${invalidSkip.ok}, final=${testOrder.status}, vehicle=${testVehicles[0].status}`,
    invalidSkip.ok === false && tConfirm.ok && tAccept.ok && tTransit.ok && tDeliver.ok && testOrder.status === ORDER_STATUS.DELIVERED && testVehicles[0].status === 'Delivered' && testSup[0].totalStock === 40
  );

  // 11. Full runOrchestration() output
  check(
    '11. Full runOrchestration() output',
    'Includes explanation, weather, supply, location, route, humanApprovalRequired=true, autoDispatch=false',
    `log=${orch.log.length}, humanApproval=${orch.humanApprovalRequired}, autoDispatch=${orch.autoDispatch}`,
    Boolean(orch.explanation && orch.weatherAssessment && orch.supplyAssessment && orch.locationAssessment && orch.routeAssessment && orch.humanApprovalRequired === true && orch.autoDispatch === false && orch.log.length >= 5)
  );

  return results;
}
