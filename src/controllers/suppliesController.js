import { appState, notify } from '../store/appStore.js';
import { sanitizeText, clampPositiveInt, isValidLatLng, containsPrivateContactInfo } from '../utils/validation.js';
import { fetchWeatherForZone } from '../services/weatherService.js';
import { restockSupply } from '../services/inventoryService.js';
import { syncDocToFirestoreOptional } from '../services/firebaseService.js';
import { runOrchestration } from '../agents/coordinationAgent.js';
import { FIRESTORE_RULES_PREVIEW } from '../components/alertsChecklistSection.js';
import { requirePermission } from './consoleController.js';

/**
 * Builds event handlers for Supplies, Relief Centres, Weather, Alerts & Checklists.
 * @param {Function} showToast
 * @param {Function} render
 */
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
      syncDocToFirestoreOptional(appState.firebaseStatus, 'supplies', sup.id, sup);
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
      const newSup = {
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
      };
      appState.supplies.unshift(newSup);
      syncDocToFirestoreOptional(appState.firebaseStatus, 'supplies', newSup.id, newSup);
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
      syncDocToFirestoreOptional(appState.firebaseStatus, 'reliefCentres', rc.id, rc);
      showToast(`${rc.name} status updated to ${rc.status}.`, 'success');
      notify();
    },
    onVerifyCentre: (centreId) => {
      if (!requirePermission('manageCentres', 'Verify Relief Centre', showToast)) return;
      const rc = appState.reliefCentres.find((c) => c.id === centreId);
      if (!rc) return;
      rc.verified = true;
      rc.updatedAt = new Date().toLocaleTimeString();
      syncDocToFirestoreOptional(appState.firebaseStatus, 'reliefCentres', rc.id, rc);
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
      syncDocToFirestoreOptional(appState.firebaseStatus, 'requests', newReq.id, newReq);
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
      const newRep = {
        id: `COM-${appState.communityReports.length + 1}`,
        area: 'Public Corridor Observation (DEMO)',
        submittedAt: new Date().toLocaleTimeString(),
        text: clean,
        verified: false,
        flaggedCount: 0
      };
      appState.communityReports.unshift(newRep);
      syncDocToFirestoreOptional(appState.firebaseStatus, 'communityReports', newRep.id, newRep);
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
