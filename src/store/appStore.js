import { createDemoDataset } from '../data/demoData.js';
import { loadDemoSnapshot, saveDemoSnapshot, clearDemoSnapshot } from '../services/firebaseService.js';

function initState() {
  const base = createDemoDataset();
  const saved = loadDemoSnapshot();
  const merged = saved ? { ...base, ...saved } : base;

  // Rebuild allocation registry from active orders so duplicate allocations remain blocked after reload
  const allocationRegistry = new Set();
  (merged.deliveryOrders || []).forEach((o) => {
    if (
      o.allocationId &&
      o.status !== 'DELIVERED' &&
      o.status !== 'VOLUNTEER DECLINES' &&
      o.status !== 'COORDINATOR REJECTED'
    ) {
      allocationRegistry.add(o.allocationId);
    }
  });

  return {
    ...merged,
    lang: merged.lang || 'en',
    role: merged.role || 'Coordinator',
    authUser: null,
    activeTab: 'console',
    selectedRequestId: merged.requests?.[0]?.id || 'REQ-101',
    selectedRadiusKm: 10,
    demoWeatherMode: false,
    weatherLoading: false,
    orchestrationLoading: false,
    placeHazardMode: false,
    pendingHazardCoords: null,
    gpsOptIn: false,
    firebaseStatus: { mode: 'DEMO', configured: false, message: 'Operating in DEMO mode.' },
    weather: {
      area: merged.requests?.[0]?.area || 'Velachery Approx. Zone (DEMO)',
      lat: merged.requests?.[0]?.lat || 12.9815,
      lng: merged.requests?.[0]?.lng || 80.2180,
      temperatureC: 27.4,
      rainfallMm: 14.2,
      windKmh: 28.5,
      precipProb: 72,
      forecastSummary: 'DEMO DATA: Simulated coastal shower baseline.',
      riskLevel: 'MODERATE',
      source: 'DEMO Fallback (Baseline)',
      fetchedAt: new Date().toLocaleTimeString(),
      lastSuccessAt: null,
      isDemo: true,
      error: null
    },
    visibleLayers: {
      centres: true,
      depots: true,
      requests: true,
      volunteers: true,
      hazards: true,
      routes: true,
      vehicles: true
    },
    mapCategoryFilter: 'ALL',
    mapRadiusFilterKm: 'ALL',
    mapCenter: { lat: 12.995, lng: 80.220, label: 'Chennai Operations Baseline' },
    agentSnapshots: {
      weather: { status: 'WAITING', input: 'Selected request coordinates', output: 'Awaiting orchestration' },
      supply: { status: 'WAITING', input: 'Supplier inventory ledger', output: 'Awaiting orchestration' },
      location: { status: 'WAITING', input: '10 km search radius', output: 'Awaiting orchestration' },
      hazard: { status: 'WAITING', input: 'Active hazard circles', output: 'Awaiting orchestration' },
      coordinator: { status: 'WAITING', input: 'Ranked rules engine', output: 'Awaiting orchestration' }
    },
    lastOrchestration: null,
    executionLog: [],
    allocationRegistry,
    notifications: ['RLS WORKERS initialized in local DEMO mode.']
  };
}

export const appState = initState();
const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(persist = true) {
  if (persist) {
    saveDemoSnapshot({
      reliefCentres: appState.reliefCentres,
      supplies: appState.supplies,
      requests: appState.requests,
      volunteers: appState.volunteers,
      hazards: appState.hazards,
      vehicles: appState.vehicles,
      deliveryOrders: appState.deliveryOrders,
      communityReports: appState.communityReports,
      checklist: appState.checklist,
      lang: appState.lang,
      role: appState.role
    });
  }
  listeners.forEach((fn) => fn(appState));
}

export function resetDemoState() {
  clearDemoSnapshot();
  const fresh = initState();
  Object.assign(appState, fresh);
  notify(false);
}
