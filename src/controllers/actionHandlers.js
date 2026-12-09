import { appState, notify, resetDemoState } from '../store/appStore.js';
import { sanitizeText, clampPositiveInt, isValidLatLng, containsPrivateContactInfo } from '../utils/validation.js';
import { hasPermission } from '../utils/permissions.js';
import {
  signInFirebaseEmail,
  signOutFirebase,
  saveHazardToFirestoreOptional
} from '../services/firebaseService.js';
import { fetchWeatherForZone } from '../services/weatherService.js';
import { reserveStock, restockSupply } from '../services/inventoryService.js';
import { ORDER_STATUS, transitionDeliveryOrder } from '../services/orderService.js';
import { runOrchestration } from '../agents/coordinationAgent.js';
import { executeAllAutomatedTests } from '../utils/testRunner.js';
import { FIRESTORE_RULES_PREVIEW } from '../pages/suppliesWeatherPage.js';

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
 * Executes the 5-agent sequential orchestration pipeline for the active request.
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

/**
 * Reserves stock for the top recommendation and creates a PROPOSED MATCH order.
 */
export function proposeTopOrder(showToast) {
  if (!requirePermission('proposeOrder', 'Create Proposed Match', showToast)) return;
  const res = appState.lastOrchestration;
  const top = res?.topRecommendation;
  if (!top || top.allocatableQty <= 0) {
    showToast('No allocatable stock at top recommendation.', 'error');
    return;
  }

  const supply = appState.supplies.find((s) => s.id === top.supplyId);
  const allocationId = `ALLOC-${res.request.id}-${supply.id}`;
  const reserved = reserveStock(supply, top.allocatableQty, allocationId, appState.allocationRegistry);
  if (!reserved.ok) {
    showToast(reserved.reason, 'error');
    return;
  }

  const chosenVehicle = res.recommendedVehicle || appState.vehicles.find((v) => v.status === 'Idle') || appState.vehicles[0];
  const orderId = `ORD-${501 + appState.deliveryOrders.length}`;
  appState.deliveryOrders.unshift({
    id: orderId,
    allocationId,
    requestId: res.request.id,
    supplyId: supply.id,
    supplierId: supply.supplierId,
    supplierName: supply.supplierName,
    destinationArea: res.request.area,
    itemKey: supply.itemKey,
    itemName: supply.itemName,
    qty: top.allocatableQty,
    status: ORDER_STATUS.PROPOSED,
    vehicleId: chosenVehicle ? chosenVehicle.id : 'VAN-01',
    vehicleProgress: 0,
    avoidedHazards: [...top.route.avoidedHazards],
    waypoints: top.route.waypoints,
    distanceKm: top.route.distanceKm,
    etaMin: top.route.etaMin,
    history: [`${new Date().toLocaleTimeString()} — Proposed Match created (${top.allocatableQty} units reserved)`]
  });

  showToast(`Created ${orderId} (PROPOSED MATCH). Coordinator confirmation required next.`, 'success');
  notify();
}

/** Handlers for the Swarm Console view. */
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
    onClearLog: () => {
      appState.executionLog = [];
      notify(false);
    }
  };
}

/** Handlers for the Tactical Map & Directory view. */
export function buildMapHandlers(mapService, showToast) {
  return {
    onMapClick: (latlng) => {
      if (!appState.placeHazardMode) return;
      if (!requirePermission('placeHazard', 'Place hazard on map', showToast)) {
        appState.placeHazardMode = false;
        notify(false);
        return;
      }
      appState.pendingHazardCoords = {
        lat: Number(latlng.lat.toFixed(5)),
        lng: Number(latlng.lng.toFixed(5))
      };
      appState.placeHazardMode = false;
      showToast(
        `Coordinates (${appState.pendingHazardCoords.lat}, ${appState.pendingHazardCoords.lng}) captured in the Hazard Form below. Enter a name and submit.`,
        'success'
      );
      notify(false);
      const nameInput = document.getElementById('haz-form-name');
      if (nameInput) nameInput.focus();
    },
    onAreaSearch: async (rawQuery) => {
      const q = sanitizeText(rawQuery);
      if (!q) return;
      const local = [...appState.requests, ...appState.reliefCentres, ...appState.supplies].find((x) =>
        (x.area || x.name || x.supplierName || '').toLowerCase().includes(q.toLowerCase())
      );
      if (local) {
        appState.mapCenter = { lat: local.lat, lng: local.lng, label: local.area || local.name || local.supplierName };
        mapService.focus(local.lat, local.lng, 14);
        showToast(`Centered map on ${appState.mapCenter.label}.`);
        notify(false);
        return;
      }
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, {
          referrerPolicy: 'no-referrer'
        });
        const hits = await res.json();
        if (hits?.[0] && isValidLatLng(hits[0].lat, hits[0].lon)) {
          const lat = Number(hits[0].lat);
          const lng = Number(hits[0].lon);
          appState.mapCenter = { lat, lng, label: sanitizeText(hits[0].display_name) };
          mapService.focus(lat, lng, 13);
          showToast(`Centered map on ${appState.mapCenter.label}`);
          notify(false);
        } else {
          showToast(`No area matched "${q}".`, 'error');
        }
      } catch {
        showToast(`Offline search: no local zone matched "${q}".`, 'error');
      }
    },
    onSetManualCenter: ({ label, lat, lng }) => {
      if (!isValidLatLng(lat, lng)) {
        showToast('Please enter valid latitude (-90..90) and longitude (-180..180).', 'error');
        return;
      }
      const cleanLabel = sanitizeText(label) || `Manual Zone (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
      appState.mapCenter = { lat, lng, label: cleanLabel };
      mapService.focus(lat, lng, 13);
      showToast(`Map center updated to ${cleanLabel}.`, 'success');
      notify(false);
    },
    onFilterCategory: (cat) => {
      appState.mapCategoryFilter = cat;
      notify(false);
    },
    onFilterRadius: (val) => {
      appState.mapRadiusFilterKm = val;
      notify(false);
    },
    onGeolocate: () => {
      if (!navigator.geolocation) {
        showToast('Geolocation is not supported in this browser.', 'error');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(3));
          const lng = Number(pos.coords.longitude.toFixed(3));
          appState.mapCenter = { lat, lng, label: 'Device Approximate Area' };
          mapService.focus(lat, lng, 13);
          showToast(`Centered on approximate device location (~${lat}, ${lng}).`, 'success');
          notify(false);
        },
        (err) => {
          showToast(`Location permission denied or unavailable (${err.message}). Keeping default view.`, 'error');
        },
        { timeout: 6000 }
      );
    },
    onTogglePlaceHazard: () => {
      if (!requirePermission('placeHazard', 'Mark hazard on map', showToast)) return;
      appState.placeHazardMode = !appState.placeHazardMode;
      notify(false);
    },
    onToggleLayer: (layer, checked) => {
      appState.visibleLayers[layer] = checked;
      mapService.renderAll(appState);
    },
    onSubmitHazardForm: async ({ name, category, description, lat, lng, radiusKm }) => {
      if (!requirePermission('placeHazard', 'Add Hazard Zone', showToast)) return;
      const cleanName = sanitizeText(name);
      if (!cleanName || !isValidLatLng(lat, lng)) {
        showToast('Please provide a valid hazard name and coordinates.', 'error');
        return;
      }
      const hazard = {
        id: `HAZ-${appState.hazards.length + 1}`,
        name: cleanName,
        category: sanitizeText(category),
        description: sanitizeText(description),
        lat,
        lng,
        radiusKm: Math.max(0.2, Math.min(15, Number(radiusKm) || 0.7))
      };
      appState.hazards.push(hazard);
      await saveHazardToFirestoreOptional(appState.firebaseStatus, hazard);
      showToast(`Hazard "${cleanName}" created.`, 'success');
      notify();
    }
  };
}

/** Handlers for the Delivery Orders, Fleet Tracker & Volunteer Connect view. */
export function buildOrdersHandlers(showToast) {
  return {
    onToggleGpsOptIn: () => {
      if (!requirePermission('volunteerGpsOptIn', 'Volunteer GPS Opt-In', showToast)) return;
      appState.gpsOptIn = !appState.gpsOptIn;
      showToast(`Volunteer GPS Opt-In turned ${appState.gpsOptIn ? 'ON (active transit only)' : 'OFF'}.`);
      notify(false);
    },
    onOrderAction: (orderId, action) => {
      const order = appState.deliveryOrders.find((o) => o.id === orderId);
      const res = transitionDeliveryOrder(
        order,
        action,
        appState.role,
        appState.supplies,
        appState.allocationRegistry,
        appState.vehicles
      );
      if (!res.ok) {
        showToast(res.reason, 'error');
        return;
      }
      const hasActiveTransit = appState.deliveryOrders.some((o) => o.status === ORDER_STATUS.IN_TRANSIT);
      if (!hasActiveTransit && appState.gpsOptIn) {
        appState.gpsOptIn = false;
      }
      showToast(`Order ${order.id} updated to ${order.status}.`, 'success');
      notify();
    },
    onToggleVolunteerAvailability: (volId) => {
      if (!requirePermission('updateVolunteerProfile', 'Update Volunteer Availability', showToast)) return;
      const vol = appState.volunteers.find((v) => v.id === volId);
      if (!vol) return;
      const cycle = ['Available', 'Standby', 'Off Duty'];
      vol.availability = cycle[(cycle.indexOf(vol.availability) + 1) % cycle.length];
      showToast(`${vol.codename} status updated to ${vol.availability}.`, 'success');
      notify();
    },
    onVerifyVolunteer: (volId) => {
      if (!requirePermission('verifyCommunityReport', 'Verify Volunteer', showToast)) return;
      const vol = appState.volunteers.find((v) => v.id === volId);
      if (!vol) return;
      vol.verified = true;
      showToast(`${vol.codename} marked verified.`, 'success');
      notify();
    },
    onAddVolunteer: ({ codename, serviceArea, supportCategory }) => {
      if (!requirePermission('updateVolunteerProfile', 'Register Volunteer Profile', showToast)) return;
      const cleanName = sanitizeText(codename);
      const cleanArea = sanitizeText(serviceArea);
      if (!cleanName || !cleanArea) {
        showToast('Please enter display codename and approximate service area.', 'error');
        return;
      }
      if (containsPrivateContactInfo(cleanName) || containsPrivateContactInfo(cleanArea)) {
        showToast('Privacy guard: do not enter phone numbers or email addresses in public volunteer fields.', 'error');
        return;
      }
      appState.volunteers.unshift({
        id: `VOL-${10 + appState.volunteers.length}`,
        codename: `${cleanName} (DEMO)`,
        serviceArea: cleanArea,
        supportCategory: sanitizeText(supportCategory),
        verified: false,
        availability: 'Available',
        lat: 12.995,
        lng: 80.220,
        serviceRadiusKm: 2.0
      });
      showToast(`Volunteer profile "${cleanName}" saved without private contact fields.`, 'success');
      notify();
    }
  };
}

/** Handlers for Supplies, Relief Centres, Weather, Alerts & Checklists. */
export function buildSuppliesHandlers(showToast, render) {
  return {
    onRestockSupply: (supplyId, addQty) => {
      if (!requirePermission('manageSupplies', 'Restock Supply', showToast)) return;
      const sup = appState.supplies.find((s) => s.id === supplyId);
      const res = restockSupply(sup, addQty);
      if (!res.ok) {
        showToast(res.reason, 'error');
        return;
      }
      showToast(`Restocked +${addQty} units for ${sup.itemName}.`, 'success');
      notify();
    },
    onAddSupply: ({ itemName, category, supplierArea, totalStock }) => {
      if (!requirePermission('manageSupplies', 'Add Supply Listing', showToast)) return;
      const cleanName = sanitizeText(itemName);
      const cleanArea = sanitizeText(supplierArea);
      const qty = clampPositiveInt(totalStock, 1, 1000);
      if (!cleanName || !cleanArea || !qty) {
        showToast('Invalid supply inputs.', 'error');
        return;
      }
      if (containsPrivateContactInfo(cleanName) || containsPrivateContactInfo(cleanArea)) {
        showToast('Privacy guard: do not include phone numbers or emails in supply listings.', 'error');
        return;
      }
      const keyMap = { Water: 'water_packs', Food: 'food_kits', Clothes: 'clothes_kits', 'First Aid': 'med_kits' };
      const key = keyMap[category] || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      appState.supplies.unshift({
        id: `SUP-${appState.supplies.length + 1}`,
        itemKey: key,
        itemName: `${cleanName} (DEMO)`,
        category: sanitizeText(category),
        supplierId: `DEP-${appState.supplies.length + 1}`,
        supplierName: `${cleanArea} Depot (DEMO)`,
        supplierArea: cleanArea,
        lat: 13.01,
        lng: 80.22,
        totalStock: qty,
        reservedStock: 0,
        updatedAt: new Date().toLocaleTimeString()
      });
      showToast(`Added supply listing "${cleanName}".`, 'success');
      notify();
    },
    onCycleCentreStatus: (centreId) => {
      if (!requirePermission('manageCentres', 'Update Relief Centre Status', showToast)) return;
      const rc = appState.reliefCentres.find((c) => c.id === centreId);
      if (!rc) return;
      const statuses = ['Open', 'Near Capacity', 'Closed'];
      rc.status = statuses[(statuses.indexOf(rc.status) + 1) % statuses.length];
      rc.updatedAt = new Date().toLocaleTimeString();
      showToast(`${rc.name} status updated to ${rc.status}.`, 'success');
      notify();
    },
    onVerifyCentre: (centreId) => {
      if (!requirePermission('manageCentres', 'Verify Relief Centre', showToast)) return;
      const rc = appState.reliefCentres.find((c) => c.id === centreId);
      if (!rc) return;
      rc.verified = true;
      rc.updatedAt = new Date().toLocaleTimeString();
      showToast(`${rc.name} verified by coordinator.`, 'success');
      notify();
    },
    onSubmitRequest: async (payload) => {
      const area = sanitizeText(payload.area);
      const landmark = sanitizeText(payload.landmark);
      const description = sanitizeText(payload.description);
      const qty = clampPositiveInt(payload.qty, 1, 1000);
      if (!area || !landmark || !qty || !isValidLatLng(payload.lat, payload.lng)) {
        showToast('Please provide valid request details and coordinates.', 'error');
        return;
      }
      if (containsPrivateContactInfo(area) || containsPrivateContactInfo(landmark) || containsPrivateContactInfo(description)) {
        showToast('Privacy guard: never include phone numbers or emails in public requests.', 'error');
        return;
      }
      const newReq = {
        id: `REQ-${101 + appState.requests.length}`,
        itemKey: payload.itemKey,
        itemName: payload.itemName,
        category: payload.category,
        qty,
        priority: payload.priority,
        area: area.includes('Approx') ? area : `${area} (Approx.)`,
        landmark,
        description,
        lat: payload.lat,
        lng: payload.lng,
        approxRadiusKm: 0.7,
        createdAt: new Date().toLocaleTimeString()
      };
      appState.requests.unshift(newReq);
      appState.selectedRequestId = newReq.id;
      appState.lastOrchestration = await runOrchestration(newReq, {
        supplies: appState.supplies,
        reliefCentres: appState.reliefCentres,
        hazards: appState.hazards,
        vehicles: appState.vehicles,
        radiusKm: appState.selectedRadiusKm,
        forceDemoWeather: appState.demoWeatherMode
      });
      showToast(`Relief request ${newReq.id} added and matching recommendations recalculated.`, 'success');
      notify();
    },
    onFetchWeather: async () => {
      const req = appState.requests.find((r) => r.id === appState.selectedRequestId) || appState.requests[0];
      appState.weatherLoading = true;
      render();
      appState.weather = await fetchWeatherForZone(req, {
        forceDemo: appState.demoWeatherMode,
        lastSuccessAt: appState.weather.lastSuccessAt
      });
      appState.weatherLoading = false;
      showToast(`Weather updated for ${req.area}: ${appState.weather.riskLevel} risk.`);
      notify(false);
    },
    onToggleDemoWeather: async () => {
      appState.demoWeatherMode = !appState.demoWeatherMode;
      const req = appState.requests.find((r) => r.id === appState.selectedRequestId) || appState.requests[0];
      appState.weather = await fetchWeatherForZone(req, {
        forceDemo: appState.demoWeatherMode,
        lastSuccessAt: appState.weather.lastSuccessAt
      });
      notify(false);
    },
    onFlagCommunity: (id) => {
      const rep = appState.communityReports.find((r) => r.id === id);
      if (rep) {
        rep.flaggedCount += 1;
        showToast(`Flagged inaccurate listing on report ${rep.id}.`);
        notify();
      }
    },
    onVerifyCommunity: (id) => {
      if (!requirePermission('verifyCommunityReport', 'Verify Community Report', showToast)) return;
      const rep = appState.communityReports.find((r) => r.id === id);
      if (rep) {
        rep.verified = true;
        showToast(`Community report ${rep.id} verified.`, 'success');
        notify();
      }
    },
    onAddCommunityReport: (text) => {
      const clean = sanitizeText(text);
      if (!clean) return;
      if (containsPrivateContactInfo(clean)) {
        showToast('Privacy guard: phone numbers and email addresses are blocked in public reports.', 'error');
        return;
      }
      appState.communityReports.unshift({
        id: `COM-${appState.communityReports.length + 1}`,
        area: 'Public Corridor Observation (DEMO)',
        submittedAt: new Date().toLocaleTimeString(),
        text: clean,
        verified: false,
        flaggedCount: 0
      });
      showToast('Community report added (unverified).');
      notify();
    },
    onToggleChecklist: (id, checked) => {
      const item = appState.checklist.find((c) => c.id === id);
      if (item) {
        item.checked = checked;
        notify();
      }
    },
    onCopyRules: async () => {
      try {
        await navigator.clipboard.writeText(FIRESTORE_RULES_PREVIEW);
        showToast('Copied firestore.rules preview to clipboard.', 'success');
      } catch {
        showToast('Clipboard unavailable; use Download instead.', 'error');
      }
    },
    onDownloadRules: () => {
      const blob = new Blob([FIRESTORE_RULES_PREVIEW], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'firestore.rules';
      a.click();
      URL.revokeObjectURL(a.href);
    }
  };
}

/** Handlers for Account, Login, RBAC & Automated Tests. */
export function buildRbacHandlers(showToast, setTestResults, render) {
  return {
    onRoleChange: (role) => {
      appState.role = role;
      appState.placeHazardMode = false;
      showToast(`Prototype role switched to ${role}.`);
      notify();
    },
    onResetDemo: () => {
      resetDemoState();
      showToast('DEMO dataset restored to initial state.', 'success');
      render();
    },
    onFirebaseLogin: async (email, password) => {
      const res = await signInFirebaseEmail(appState.firebaseStatus, sanitizeText(email), password);
      if (!res.ok) {
        showToast(res.reason, 'error');
        return;
      }
      appState.authUser = { uid: res.uid };
      appState.role = res.role;
      showToast(`Signed in via Firebase (${res.role}).`, 'success');
      notify(false);
    },
    onFirebaseLogout: async () => {
      await signOutFirebase(appState.firebaseStatus);
      appState.authUser = null;
      appState.role = 'Public';
      showToast('Signed out.');
      notify(false);
    },
    onRunTests: async () => {
      const results = await executeAllAutomatedTests();
      setTestResults(results);
      const passed = results.filter((t) => t.pass).length;
      showToast(`Automated test suite finished: ${passed}/${results.length} passed.`, passed === results.length ? 'success' : 'error');
      render();
    }
  };
}
