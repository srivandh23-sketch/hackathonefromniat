import { appState, subscribe, notify } from './store/appStore.js';
import { I18N } from './utils/i18n.js';
import { initFirebaseOptional, subscribeFirestoreCollections } from './services/firebaseService.js';
import { ORDER_STATUS } from './services/orderService.js';
import { TacticalMapService } from './services/mapService.js';
import { executeAllAutomatedTests } from './utils/testRunner.js';

import { executeSwarmOrchestration, buildConsoleHandlers } from './controllers/consoleController.js';
import { buildMapHandlers } from './controllers/mapController.js';
import { buildOrdersHandlers } from './controllers/ordersController.js';
import { buildSuppliesHandlers } from './controllers/suppliesController.js';
import { buildRbacHandlers } from './controllers/accountController.js';

import { renderStatusStrip } from './components/statusStrip.js';
import { renderHeader } from './components/header.js';
import { renderSidebar } from './components/sidebar.js';
import { renderFooter } from './components/footer.js';
import { renderSwarmConsolePage } from './pages/swarmConsolePage.js';
import { renderTacticalMapPage } from './pages/tacticalMapPage.js';
import { renderOrdersFleetPage } from './pages/ordersFleetPage.js';
import { renderSuppliesWeatherPage } from './pages/suppliesWeatherPage.js';
import { renderRbacTestsPage } from './pages/rbacTestsPage.js';

const mapService = new TacticalMapService();
let latestTestResults = null;

/** Announces operational status changes to screen readers via the live region. */
function announce(msg) {
  const el = document.getElementById('aria-announcer');
  if (el) {
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 30);
  }
}

/** Shows a visible status banner and pushes to notification history. */
function showToast(msg, type = 'info') {
  const toast = document.getElementById('toast-banner');
  if (!toast) return;
  toast.hidden = false;
  toast.className = `toast-banner ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`;
  toast.textContent = msg;
  appState.notifications.unshift(msg);
  appState.notifications = appState.notifications.slice(0, 15);
  announce(msg);
}

function applyStaticI18n() {
  const dict = I18N[appState.lang];
  document.documentElement.lang = appState.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });
}

/** Renders the shell chrome and active tab view. */
function render() {
  applyStaticI18n();
  renderStatusStrip(document.getElementById('top-status-strip'), appState);

  renderHeader(document.getElementById('app-header'), appState, {
    onRoleChange: (role) => {
      appState.role = role;
      appState.placeHazardMode = false;
      showToast(`Prototype role switched to ${role}.`);
      notify();
    },
    onLangToggle: () => {
      appState.lang = appState.lang === 'en' ? 'ta' : 'en';
      notify();
    },
    onNotifClick: () => {
      showToast(appState.notifications[0] || 'No new notifications.');
    }
  });

  renderSidebar(document.getElementById('app-sidebar'), appState, (tabId) => {
    appState.activeTab = tabId;
    document.querySelectorAll('.tab-view').forEach((sec) => sec.classList.remove('active'));
    document.getElementById(`tab-${tabId}`).classList.add('active');
    render();
    if (tabId === 'map') mapService.invalidate();
  });

  renderFooter(document.getElementById('app-footer'), appState);

  document.querySelectorAll('.tab-view').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `tab-${appState.activeTab}`);
  });

  if (appState.activeTab === 'console') {
    renderSwarmConsolePage(document.getElementById('tab-console'), appState, buildConsoleHandlers(showToast, render));
  } else if (appState.activeTab === 'map') {
    renderTacticalMapPage(document.getElementById('tab-map'), appState, mapService, buildMapHandlers(mapService, showToast));
  } else if (appState.activeTab === 'orders') {
    renderOrdersFleetPage(document.getElementById('tab-orders'), appState, mapService, buildOrdersHandlers(showToast));
  } else if (appState.activeTab === 'supplies') {
    renderSuppliesWeatherPage(document.getElementById('tab-supplies'), appState, buildSuppliesHandlers(showToast, render));
  } else if (appState.activeTab === 'rbac') {
    renderRbacTestsPage(
      document.getElementById('tab-rbac'),
      appState,
      latestTestResults,
      buildRbacHandlers(showToast, (res) => { latestTestResults = res; }, render)
    );
  }
}

/** Periodically advances simulated IN TRANSIT vehicles along their detour waypoints. */
function startFleetSimulation() {
  setInterval(() => {
    let anyInTransit = false;
    appState.deliveryOrders.forEach((o) => {
      if (o.status === ORDER_STATUS.IN_TRANSIT) {
        o.vehicleProgress = Math.min(0.98, (o.vehicleProgress || 0) + 0.03);
        mapService.updateVehiclePosition(o);
        anyInTransit = true;
      }
    });
    if (anyInTransit && appState.activeTab === 'orders') {
      const gpsBadge = document.getElementById('orders-gps-badge');
      const active = appState.deliveryOrders.find((o) => o.status === ORDER_STATUS.IN_TRANSIT);
      if (gpsBadge && appState.gpsOptIn && active) {
        const pos = mapService.interpolateWaypoints(active.waypoints, active.vehicleProgress || 0);
        gpsBadge.textContent = `Sharing Approx. Zone (${pos[0].toFixed(2)}, ${pos[1].toFixed(2)}) for ${active.id}`;
      }
    }
  }, 800);
}

subscribe(render);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && appState.placeHazardMode) {
    appState.placeHazardMode = false;
    showToast('Cancelled map hazard placement mode.');
    notify(false);
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  appState.firebaseStatus = await initFirebaseOptional();
  if (appState.firebaseStatus.configured) {
    subscribeFirestoreCollections(
      appState.firebaseStatus,
      ['supplies', 'requests', 'reliefCentres', 'volunteers', 'hazards', 'deliveryOrders', 'communityReports'],
      (colName, items) => {
        appState[colName] = items;
        render();
      }
    );
  }
  render();
  startFleetSimulation();
  await executeSwarmOrchestration(showToast, render);
  latestTestResults = await executeAllAutomatedTests();
  render();
});
