import { appState, notify } from '../store/appStore.js';
import { hasPermission } from '../utils/permissions.js';
import { reserveStock } from '../services/inventoryService.js';
import { ORDER_STATUS } from '../services/orderService.js';
import { syncDocToFirestoreOptional } from '../services/firebaseService.js';
import { runOrchestration } from '../agents/coordinationAgent.js';

/**
 * Checks RBAC permission and surfaces an accessible error toast if denied.
 * @param {string} action
 * @param {string} label
 * @param {Function} showToast
 * @returns {boolean}
 */
export function requirePermission(action, label, showToast) {
  if (hasPermission(appState.role, action)) return true;
  showToast(`Permission denied for role "${appState.role}" on "${label}".`, 'error');
  return false;
}

/**
 * Runs the 5-agent sequential orchestration pipeline for the active relief request.
 * @param {Function} showToast
 * @param {Function} render
 */
export async function executeSwarmOrchestration(showToast, render) {
  if (!requirePermission('runOrchestration', 'Run Swarm Orchestration', showToast)) return;
  const req = appState.requests.find((r) => r.id === appState.selectedRequestId) || appState.requests[0];
  if (!req) return;

  appState.orchestrationLoading = true;
  appState.agentSnapshots = {
    weather: { status: 'RUNNING', input: req.area, output: 'Fetching weather...' },
    supply: { status: 'WAITING', input: `${req.qty} x ${req.itemName}`, output: 'Queued' },
    location: { status: 'WAITING', input: `${appState.selectedRadiusKm} km`, output: 'Queued' },
    hazard: { status: 'WAITING', input: `${appState.hazards.length} hazards`, output: 'Queued' },
    coordinator: { status: 'WAITING', input: 'Scoring engine', output: 'Queued' }
  };
  render();

  const res = await runOrchestration(req, {
    supplies: appState.supplies,
    reliefCentres: appState.reliefCentres,
    hazards: appState.hazards,
    vehicles: appState.vehicles,
    radiusKm: appState.selectedRadiusKm,
    forceDemoWeather: appState.demoWeatherMode,
    lastWeatherSuccessAt: appState.weather.lastSuccessAt
  });

  appState.orchestrationLoading = false;
  appState.weather = res.weatherAssessment;
  appState.lastOrchestration = res;
  appState.executionLog = [...res.log, ...appState.executionLog].slice(0, 60);

  appState.agentSnapshots = {
    weather: {
      status: res.weatherAssessment.riskLevel === 'HIGH' ? 'WARN' : 'DONE',
      input: res.request.area,
      output: `${res.weatherAssessment.riskLevel} (${res.weatherAssessment.source})`
    },
    supply: {
      status: res.supplyAssessment.hasRegionalShortage ? 'WARN' : 'DONE',
      input: `${req.qty} x ${req.itemName}`,
      output: res.supplyAssessment.hasRegionalShortage
        ? `Shortage: ${res.supplyAssessment.regionalShortage} units`
        : `${res.supplyAssessment.totalRegionalAvailable} available`
    },
    location: {
      status: res.locationAssessment.nearbySuppliers.length ? 'DONE' : 'WARN',
      input: `${appState.selectedRadiusKm} km radius`,
      output: `${res.locationAssessment.nearbySuppliers.length} suppliers, ${res.locationAssessment.nearbyCentres.length} centres`
    },
    hazard: {
      status: res.routeAssessment.avoidedHazardNames.length ? 'WARN' : 'DONE',
      input: `${appState.hazards.length} hazard zones`,
      output: res.routeAssessment.avoidedHazardNames.length
        ? `Avoided: ${res.routeAssessment.avoidedHazardNames.join(', ')}`
        : 'Corridors clear'
    },
    coordinator: {
      status: res.topRecommendation ? 'DONE' : 'WARN',
      input: `${res.rankedRecommendations.length} ranked`,
      output: res.topRecommendation
        ? `Top: ${res.topRecommendation.supplierName} (${res.topRecommendation.score})`
        : 'No match'
    }
  };

  showToast(
    res.topRecommendation
      ? `Swarm finished: Top match ${res.topRecommendation.supplierName} (${res.topRecommendation.score}/100). Coordinator approval required.`
      : 'Swarm finished: No matching suppliers available.',
    res.topRecommendation ? 'success' : 'error'
  );
  notify();
}

async function createOrderFromCandidate(res, cand, qtyToReserve, vehicle) {
  const supply = appState.supplies.find((s) => s.id === cand.supplyId);
  const allocationId = `ALLOC-${res.request.id}-${supply.id}`;
  const reserved = reserveStock(supply, qtyToReserve, allocationId, appState.allocationRegistry);
  if (!reserved.ok) return { ok: false, reason: reserved.reason };

  const orderId = `ORD-${501 + appState.deliveryOrders.length}`;
  const order = {
    id: orderId,
    allocationId,
    requestId: res.request.id,
    supplyId: supply.id,
    supplierId: supply.supplierId,
    supplierName: supply.supplierName,
    destinationArea: res.request.area,
    itemKey: supply.itemKey,
    itemName: supply.itemName,
    qty: qtyToReserve,
    status: ORDER_STATUS.PROPOSED,
    vehicleId: vehicle ? vehicle.id : 'VAN-01',
    vehicleProgress: 0,
    avoidedHazards: [...cand.route.avoidedHazards],
    waypoints: cand.route.waypoints,
    distanceKm: cand.route.distanceKm,
    etaMin: cand.route.etaMin,
    history: [`${new Date().toLocaleTimeString()} — Proposed Match created (${qtyToReserve} units reserved)`]
  };
  appState.deliveryOrders.unshift(order);
  await syncDocToFirestoreOptional(appState.firebaseStatus, 'deliveryOrders', order.id, order);
  await syncDocToFirestoreOptional(appState.firebaseStatus, 'supplies', supply.id, supply);
  return { ok: true, orderId };
}

/**
 * Reserves stock for the top recommendation and creates a PROPOSED MATCH delivery order.
 */
export async function proposeTopOrder(showToast) {
  if (!requirePermission('proposeOrder', 'Create Proposed Match', showToast)) return;
  const res = appState.lastOrchestration;
  const top = res?.topRecommendation;
  if (!top || top.allocatableQty <= 0) {
    showToast('No allocatable stock at top recommendation.', 'error');
    return;
  }
  const vehicle = res.recommendedVehicle || appState.vehicles.find((v) => v.status === 'Idle') || appState.vehicles[0];
  const created = await createOrderFromCandidate(res, top, top.allocatableQty, vehicle);
  if (!created.ok) {
    showToast(created.reason, 'error');
    return;
  }
  showToast(`Created ${created.orderId} (PROPOSED MATCH). Coordinator confirmation required next.`, 'success');
  notify();
}

/**
 * Batch-creates PROPOSED MATCH orders across multiple depots when a split plan is needed.
 */
export async function proposeSplitOrders(showToast) {
  if (!requirePermission('proposeOrder', 'Create Split Proposed Orders', showToast)) return;
  const res = appState.lastOrchestration;
  if (!res?.splitPlan?.needed || !res.splitPlan.allocations.length) {
    showToast('No multi-depot split plan is active for this request.', 'error');
    return;
  }
  const createdIds = [];
  const idlePool = appState.vehicles.filter((v) => v.status === 'Idle');
  for (let i = 0; i < res.splitPlan.allocations.length; i++) {
    const alloc = res.splitPlan.allocations[i];
    const cand = res.rankedRecommendations.find((c) => c.supplyId === alloc.supplyId);
    if (!cand) continue;
    const veh = idlePool[i] || appState.vehicles[i % appState.vehicles.length];
    const out = await createOrderFromCandidate(res, cand, alloc.takeQty, veh);
    if (out.ok) createdIds.push(out.orderId);
  }
  if (!createdIds.length) {
    showToast('Split orders were already allocated or had zero available stock.', 'error');
    return;
  }
  showToast(`Created ${createdIds.length} split order(s) (${createdIds.join(', ')}). Coordinator confirmation required.`, 'success');
  notify();
}

/** Builds event handlers for the Swarm Console view. */
export function buildConsoleHandlers(showToast, render) {
  return {
    onSelectRequest: (id) => {
      appState.selectedRequestId = id;
      notify(false);
    },
    onSelectRadius: (r) => {
      appState.selectedRadiusKm = r;
      notify(false);
    },
    onRunOrchestration: () => executeSwarmOrchestration(showToast, render),
    onProposeTopOrder: () => proposeTopOrder(showToast),
    onProposeSplitOrders: () => proposeSplitOrders(showToast),
    onClearLog: () => {
      appState.executionLog = [];
      notify(false);
    }
  };
}
