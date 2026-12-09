import { WeatherMonitorAgent } from './weatherAgent.js';
import { SupplyFinderAgent } from './supplyAgent.js';
import { LocationFinderAgent } from './locationAgent.js';
import { HazardRouteSafetyAgent } from './hazardRouteAgent.js';

/**
 * Configurable rule-based scoring weights for Chief (Coordination Agent).
 */
export const SCORING_CONFIG = {
  supplySufficiencyMax: 45,
  distanceMax: 25,
  distancePenaltyPerKm: 1.1,
  clearRouteBonus: 15,
  detourRouteBonus: 10,
  etaMax: 10,
  etaPenaltyPerMin: 0.25,
  urgencyBonus: { High: 15, Medium: 8, Low: 0 },
  highWeatherPenalty: -5
};

/**
 * Builds a multi-depot split-fulfillment plan when no single supplier holds full requested qty.
 * @param {number} requestedQty
 * @param {Array} rankedRecommendations
 */
function buildSplitFulfillmentPlan(requestedQty, rankedRecommendations) {
  let remaining = requestedQty;
  const allocations = [];
  for (const cand of rankedRecommendations) {
    if (remaining <= 0) break;
    if (cand.availableStock <= 0) continue;
    const take = Math.min(cand.availableStock, remaining);
    allocations.push({
      supplyId: cand.supplyId,
      supplierName: cand.supplierName,
      takeQty: take,
      distanceKm: cand.route.distanceKm
    });
    remaining -= take;
  }
  return {
    needed: rankedRecommendations.length > 0 && (rankedRecommendations[0]?.allocatableQty || 0) < requestedQty,
    allocations,
    totalPlannedQty: requestedQty - remaining,
    unfulfilledShortage: Math.max(0, remaining)
  };
}

/**
 * Selects the best-fitting idle vehicle for a candidate load size.
 * @param {Array} vehicles
 * @param {number} loadQty
 */
function selectBestVehicle(vehicles, loadQty) {
  const idle = (vehicles || []).filter((v) => v.status === 'Idle');
  if (!idle.length) return null;
  const fitting = idle
    .filter((v) => v.capacityUnits >= loadQty)
    .sort((a, b) => a.capacityUnits - b.capacityUnits);
  if (fitting.length) return fitting[0];
  return [...idle].sort((a, b) => b.capacityUnits - a.capacityUnits)[0];
}

/**
 * AGENT 5: Chief (Coordination Agent)
 * Executes Nimbus, Ledger, Locator, Compass, and Chief sequentially,
 * scores and ranks candidate recommendations, computes split-fulfillment & vehicle fit,
 * returns a plain-language explanation, and requires human approval before dispatch.
 */
export async function runOrchestration(request, context = {}) {
  const {
    supplies = [],
    reliefCentres = [],
    hazards = [],
    vehicles = [],
    radiusKm = 10,
    forceDemoWeather = false,
    lastWeatherSuccessAt = null,
    onStageUpdate = null
  } = context;

  const log = [];
  const pushLog = (agent, message, status = 'DONE') => {
    const entry = {
      timestamp: new Date().toLocaleTimeString([], { hour12: false }),
      agent,
      message,
      status
    };
    log.push(entry);
    if (onStageUpdate) onStageUpdate({ entry, log: [...log] });
  };

  // 1. Nimbus — Weather Monitor Agent
  pushLog('Nimbus (Weather)', 'Checking rainfall, wind, and precipitation risk.', 'RUNNING');
  const weatherRes = await WeatherMonitorAgent.run(request, {
    forceDemoWeather,
    lastSuccessAt: lastWeatherSuccessAt
  });
  pushLog('Nimbus (Weather)', weatherRes.summary, weatherRes.weather.riskLevel === 'HIGH' ? 'WARN' : 'DONE');

  // 2. Ledger — Supply Finder Agent
  pushLog('Ledger (Supply)', `Checking inventory for ${request.qty} × ${request.itemName || request.itemKey}.`, 'RUNNING');
  const supplyRes = SupplyFinderAgent.run(request, supplies);
  pushLog('Ledger (Supply)', supplyRes.summary, supplyRes.hasRegionalShortage ? 'WARN' : 'DONE');

  // 3. Locator — Location Finder Agent
  pushLog('Locator (Location)', `Computing Haversine distances within ${radiusKm} km radius.`, 'RUNNING');
  let locationRes = LocationFinderAgent.run(request, supplyRes.evaluations, reliefCentres, radiusKm);
  if (!locationRes.nearbySuppliers.length && supplyRes.evaluations.length) {
    locationRes = LocationFinderAgent.run(request, supplyRes.evaluations, reliefCentres, 50);
    locationRes.expandedFallback = true;
    pushLog(
      'Locator (Location)',
      `No matching suppliers inside ${radiusKm} km; expanded fallback to 50 km (${locationRes.nearbySuppliers.length} found).`,
      'WARN'
    );
  } else {
    pushLog('Locator (Location)', locationRes.summary, 'DONE');
  }

  // 4. Compass — Hazard & Route Safety Agent (OSRM road network + hazard detour fallback)
  pushLog('Compass (Routes)', `Evaluating ${hazards.length} hazard zone(s) for corridor intersections.`, 'RUNNING');
  const hazardRes = await HazardRouteSafetyAgent.runAsync(
    request,
    locationRes.nearbySuppliers,
    hazards,
    weatherRes.weather.riskLevel,
    forceDemoWeather
  );
  pushLog('Compass (Routes)', hazardRes.summary, hazardRes.avoidedHazardNames.length ? 'WARN' : 'DONE');

  // 5. Chief — Coordination Agent Scoring & Ranking
  pushLog('Chief (Coordination)', 'Scoring candidates by stock sufficiency, distance, safety, ETA, and urgency.', 'RUNNING');
  const urgencyPts = SCORING_CONFIG.urgencyBonus[request.priority] ?? 0;
  const weatherPts = weatherRes.weather.riskLevel === 'HIGH' ? SCORING_CONFIG.highWeatherPenalty : 0;

  const rankedRecommendations = locationRes.nearbySuppliers
    .map((sup) => {
      const route = hazardRes.routesBySupplyId.get(sup.supplyId);
      const supplyScore = sup.sufficiencyRatio * SCORING_CONFIG.supplySufficiencyMax;
      const distScore = Math.max(0, SCORING_CONFIG.distanceMax - route.distanceKm * SCORING_CONFIG.distancePenaltyPerKm);
      const safetyScore = route.avoidedHazards.length === 0 ? SCORING_CONFIG.clearRouteBonus : SCORING_CONFIG.detourRouteBonus;
      const etaScore = Math.max(0, SCORING_CONFIG.etaMax - route.etaMin * SCORING_CONFIG.etaPenaltyPerMin);
      const rawScore = supplyScore + distScore + safetyScore + etaScore + urgencyPts + weatherPts;
      const score = Number(Math.max(0, Math.min(100, rawScore)).toFixed(1));

      const reasonParts = [
        `${Math.round(sup.sufficiencyRatio * 100)}% stock sufficiency (${sup.allocatableQty}/${request.qty})`,
        `${route.distanceKm} km route (~${route.etaMin} min @ ${route.speedKmh} km/h)`,
        route.avoidedHazards.length ? `detours around ${route.avoidedHazards.join(', ')}` : 'no hazard intersection'
      ];

      return {
        ...sup,
        route,
        score,
        scoreBreakdown: {
          supplyScore: Number(supplyScore.toFixed(1)),
          distScore: Number(distScore.toFixed(1)),
          safetyScore,
          etaScore: Number(etaScore.toFixed(1)),
          urgencyPts,
          weatherPts
        },
        reason: `Ranked using ${reasonParts.join(', ')} with ${request.priority} priority.`
      };
    })
    .sort((a, b) => b.score - a.score);

  const topRecommendation = rankedRecommendations[0] || null;
  const splitPlan = buildSplitFulfillmentPlan(request.qty, rankedRecommendations);
  const recommendedVehicle = topRecommendation ? selectBestVehicle(vehicles, topRecommendation.allocatableQty) : null;

  const explanation = topRecommendation
    ? `Chief recommends ${topRecommendation.supplierName} (score ${topRecommendation.score}/100): ${topRecommendation.reason} Weather risk is ${weatherRes.weather.riskLevel}.` +
      (recommendedVehicle ? ` Suggested vehicle: ${recommendedVehicle.label} (${recommendedVehicle.capacityUnits}u cap).` : '') +
      (splitPlan.needed ? ` Multi-depot split can supply ${splitPlan.totalPlannedQty}/${request.qty} units.` : '') +
      ' Human confirmation is required before dispatch.'
    : 'No matching suppliers were found with available stock. Consider restocking or expanding the search radius.';

  pushLog(
    'Chief (Coordination)',
    topRecommendation
      ? `Top recommendation: ${topRecommendation.supplierName} (Score ${topRecommendation.score}/100). Coordinator approval required.`
      : 'No candidate suppliers available.',
    topRecommendation ? 'DONE' : 'WARN'
  );

  return {
    request,
    radiusKm,
    weatherAssessment: weatherRes.weather,
    supplyAssessment: supplyRes,
    locationAssessment: locationRes,
    routeAssessment: hazardRes,
    rankedRecommendations,
    topRecommendation,
    splitPlan,
    recommendedVehicle,
    explanation,
    humanApprovalRequired: true,
    autoDispatch: false,
    log
  };
}
