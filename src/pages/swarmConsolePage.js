import { getAvailableStock } from '../services/inventoryService.js';
import { hasPermission } from '../utils/permissions.js';
import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';
import { icon } from '../components/icons.js';

/**
 * Renders the Swarm Console page: KPIs, orchestration trigger, Chief recommendation,
 * split-fulfillment plan, 5 agent status cards, and timestamped reasoning log.
 */
export function renderSwarmConsolePage(container, state, handlers) {
  const dict = I18N[state.lang];
  const totalAvailable = state.supplies.reduce((acc, s) => acc + getAvailableStock(s), 0);
  const regionalShortages = state.requests.filter((r) => {
    const matchingAvail = state.supplies
      .filter((s) => s.itemKey === r.itemKey)
      .reduce((acc, s) => acc + getAvailableStock(s), 0);
    return matchingAvail < r.qty;
  }).length;
  const idleVehicles = state.vehicles.filter((v) => v.status === 'Idle').length;
  const activeDeliveries = state.deliveryOrders.filter((o) => o.status === 'IN TRANSIT').length;
  const selectedReq = state.requests.find((r) => r.id === state.selectedRequestId) || state.requests[0];
  const canRun = hasPermission(state.role, 'runOrchestration');
  const canPropose = hasPermission(state.role, 'proposeOrder');
  const res = state.lastOrchestration;

  const agentCards = [
    { key: 'weather', title: 'Nimbus', role: 'Weather Monitor Agent' },
    { key: 'supply', title: 'Ledger', role: 'Supply Finder Agent' },
    { key: 'location', title: 'Locator', role: 'Location Finder Agent' },
    { key: 'hazard', title: 'Compass', role: 'Hazard & Route Safety' },
    { key: 'coordinator', title: 'Chief', role: 'Coordination Agent' }
  ];

  container.innerHTML = `
    <section class="hero-panel" aria-label="Operations overview">
      <div>
        <h2 class="hero-title">${escapeHtml(dict.heroTitle)}</h2>
        <p class="hero-copy">${escapeHtml(dict.heroCopy)}</p>
      </div>
      <span class="badge badge-turmeric">${escapeHtml(dict.prototypeBanner)}</span>
    </section>

    <div class="kpi-grid" aria-label="Operational summary metrics">
      <div class="kpi-card"><div class="kpi-label">Active Requests</div><div class="kpi-value">${state.requests.length}</div><div class="kpi-meta">DEMO DATA</div></div>
      <div class="kpi-card"><div class="kpi-label">Available Supply Units</div><div class="kpi-value">${totalAvailable}</div><div class="kpi-meta">Unreserved Stock</div></div>
      <div class="kpi-card"><div class="kpi-label">Regional Shortages</div><div class="kpi-value">${regionalShortages}</div><div class="kpi-meta">${regionalShortages ? 'Shortage flagged' : 'Covered'}</div></div>
      <div class="kpi-card"><div class="kpi-label">Relief Centres</div><div class="kpi-value">${state.reliefCentres.length}</div><div class="kpi-meta">${state.reliefCentres.filter((c) => c.verified).length} Verified</div></div>
      <div class="kpi-card"><div class="kpi-label">Idle Vehicles</div><div class="kpi-value">${idleVehicles} / ${state.vehicles.length}</div><div class="kpi-meta">Simulated Fleet</div></div>
      <div class="kpi-card"><div class="kpi-label">En Route Deliveries</div><div class="kpi-value">${activeDeliveries}</div><div class="kpi-meta">Human Confirmed</div></div>
    </div>

    <div class="card mb-md">
      <div class="card-header">
        <div>
          <h3 class="card-title">${escapeHtml(dict.consoleTitle)}</h3>
          <p class="card-subtitle">Rule-based prototype, not a trained AI model. Modules are ready for future AI integration.</p>
        </div>
        <span class="badge badge-river">${escapeHtml(dict.verifyAuthorities)}</span>
      </div>

      <div class="toolbar mb-sm">
        <div class="flex-1 min-w-md">
          <label for="console-req-select" class="field-label-sm">Request Selector</label>
          <select id="console-req-select" class="select">
            ${state.requests.map((r) => `
              <option value="${escapeHtml(r.id)}" ${r.id === state.selectedRequestId ? 'selected' : ''}>
                [${escapeHtml(r.priority)}] ${escapeHtml(r.area)} — ${r.qty} x ${escapeHtml(r.itemName)}
              </option>
            `).join('')}
          </select>
        </div>

        <div>
          <span class="field-label-sm">Distance Radius Filter</span>
          <div class="pill-group" role="group" aria-label="Search radius filter">
            ${[5, 10, 25].map((km) => `
              <button type="button" class="pill-btn console-radius-btn ${state.selectedRadiusKm === km ? 'active' : ''}" data-radius="${km}">${km} km</button>
            `).join('')}
          </div>
        </div>

        <div class="align-end">
          <button id="console-run-btn" type="button" class="btn btn-primary" ${canRun && !state.orchestrationLoading ? '' : 'disabled'} title="${canRun ? 'Run Chief orchestration' : 'Coordinator or Admin role required'}">
            ${icon('play', 15)}
            <span>${state.orchestrationLoading ? 'Running Swarm...' : escapeHtml(dict.runSwarm)}</span>
          </button>
        </div>
      </div>

      ${selectedReq ? `
        <div class="notice-box">
          <strong>Selected Request:</strong> ${escapeHtml(selectedReq.id)} ·
          <strong>Item:</strong> ${selectedReq.qty} x ${escapeHtml(selectedReq.itemName)} ·
          <strong>Priority:</strong> ${escapeHtml(selectedReq.priority)} ·
          <strong>Approx. Destination:</strong> ${escapeHtml(selectedReq.area)} (${escapeHtml(selectedReq.landmark)})
        </div>
      ` : '<div class="warn-box">No active relief requests. Submit a request in Supplies &amp; Centres.</div>'}
    </div>

    <div class="grid-2 mb-md">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Chief Recommendation</h3>
          <span class="badge badge-river">Human Approval Required</span>
        </div>
        ${res && res.topRecommendation ? renderRecommendationBody(res, canPropose) : `<p class="card-subtitle">Click "${escapeHtml(dict.runSwarm)}" to rank suppliers and calculate hazard-avoidance detours.</p>`}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Ranked Supplier Options</h3>
          <span class="badge badge-neutral">${res ? res.rankedRecommendations.length : 0} candidates</span>
        </div>
        <div class="table-wrap">
          <table>
            <caption class="sr-only">Ranked candidate suppliers scored by stock sufficiency, distance, safety, ETA, and urgency</caption>
            <thead>
              <tr>
                <th scope="col">Supplier</th>
                <th scope="col">Stock</th>
                <th scope="col">Dist / ETA</th>
                <th scope="col">Safety</th>
                <th scope="col">Score</th>
              </tr>
            </thead>
            <tbody>
              ${res && res.rankedRecommendations.length ? res.rankedRecommendations.map((c, idx) => `
                <tr>
                  <td><strong>#${idx + 1} ${escapeHtml(c.supplierName)}</strong><br/><span class="card-subtitle">${escapeHtml(c.supplierArea)}</span></td>
                  <td>${c.allocatableQty}/${c.requestedQty}<br/><span class="card-subtitle">Rem: ${c.remainingAfterAllocation}</span></td>
                  <td>${c.route.distanceKm} km<br/><span class="card-subtitle">~${c.route.etaMin} min</span></td>
                  <td>${c.route.avoidedHazards.length ? `<span class="badge badge-turmeric">Avoided ${c.route.avoidedHazards.length}</span>` : '<span class="badge badge-palm">Clear</span>'}</td>
                  <td><strong>${c.score}</strong></td>
                </tr>
              `).join('') : '<tr><td colspan="5" class="card-subtitle">No orchestration results yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="card mb-md">
      <div class="card-header">
        <div>
          <h3 class="card-title">Swarm Agents (5 Modular Rules Engines)</h3>
          <p class="card-subtitle">Rule-based prototype, not a trained AI model. Modules are ready for future AI integration.</p>
        </div>
        <span class="badge badge-neutral">Sequential Pipeline</span>
      </div>
      <div class="grid-5">
        ${agentCards.map((c) => {
          const snap = state.agentSnapshots[c.key];
          const cls = snap.status === 'WARN' ? 'warn' : snap.status === 'RUNNING' ? 'running' : '';
          const badge = snap.status === 'WARN' ? 'badge-alert' : snap.status === 'DONE' ? 'badge-palm' : 'badge-river';
          return `
            <article class="agent-card ${cls}">
              <div class="flex-row justify-between gap-xs">
                <div>
                  <strong class="text-title-sm">${escapeHtml(c.title)}</strong>
                  <div class="card-subtitle">${escapeHtml(c.role)}</div>
                </div>
                <span class="badge ${badge}">${escapeHtml(snap.status)}</span>
              </div>
              <div class="agent-kv"><strong>Input:</strong> ${escapeHtml(snap.input)}</div>
              <div class="agent-kv"><strong>Output:</strong> ${escapeHtml(snap.output)}</div>
            </article>
          `;
        }).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Swarm Reasoning &amp; Execution Log</h3>
        <button id="console-clear-log-btn" type="button" class="btn btn-secondary btn-sm">Clear Log</button>
      </div>
      <div class="log-box" aria-live="polite">
        ${state.executionLog.length ? state.executionLog.map((e) => `
          <div class="log-entry">
            <span class="log-time">${escapeHtml(e.timestamp)}</span>
            <span class="log-agent">${escapeHtml(e.agent)}:</span>
            <span>${escapeHtml(e.message)}</span>
          </div>
        `).join('') : '<div class="log-entry">No execution events logged yet.</div>'}
      </div>
    </div>
  `;

  container.querySelector('#console-req-select').addEventListener('change', (e) => handlers.onSelectRequest(e.target.value));
  container.querySelectorAll('.console-radius-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onSelectRadius(Number(btn.dataset.radius)));
  });
  container.querySelector('#console-run-btn').addEventListener('click', handlers.onRunOrchestration);
  const proposeBtn = container.querySelector('#console-propose-btn');
  if (proposeBtn) proposeBtn.addEventListener('click', handlers.onProposeTopOrder);
  const splitBtn = container.querySelector('#console-propose-split-btn');
  if (splitBtn) splitBtn.addEventListener('click', handlers.onProposeSplitOrders);
  container.querySelector('#console-clear-log-btn').addEventListener('click', handlers.onClearLog);
}

function renderRecommendationBody(res, canPropose) {
  const top = res.topRecommendation;
  const bd = top.scoreBreakdown;
  const splitHtml = res.splitPlan?.needed
    ? `<div class="warn-box mb-sm">
         <strong>Multi-Depot Split Suggestion:</strong> ${res.splitPlan.allocations.map((a) => `${a.takeQty}u from ${escapeHtml(a.supplierName)}`).join(' + ')}
         = ${res.splitPlan.totalPlannedQty}/${res.request.qty} units${res.splitPlan.unfulfilledShortage ? ` (regional deficit: ${res.splitPlan.unfulfilledShortage}u)` : ''}.
       </div>`
    : '';

  return `
    <div class="rec-highlight">
      <div class="toolbar justify-between mb-xs">
        <strong class="text-md">${escapeHtml(top.supplierName)}</strong>
        <span class="badge badge-palm">Score: ${top.score} / 100</span>
      </div>
      <div class="grid-2 gap-sm mb-sm text-sm">
        <div><strong>Available Stock:</strong> ${top.availableStock}</div>
        <div><strong>Requested Qty:</strong> ${top.requestedQty}</div>
        <div><strong>Remaining After Match:</strong> ${top.remainingAfterAllocation}</div>
        <div><strong>Destination:</strong> ${escapeHtml(res.request.area)}</div>
        <div><strong>Route Distance:</strong> ${top.route.distanceKm} km</div>
        <div><strong>Est. ETA (Weather ${escapeHtml(res.weatherAssessment.riskLevel)}):</strong> ~${top.route.etaMin} min @ ${top.route.speedKmh} km/h</div>
      </div>
      <div class="card-subtitle mb-sm">
        Score Breakdown: Stock +${bd.supplyScore} · Dist +${bd.distScore} · Safety +${bd.safetyScore} · ETA +${bd.etaScore} · Urgency +${bd.urgencyPts}${bd.weatherPts ? ` · Weather ${bd.weatherPts}` : ''}
        ${res.recommendedVehicle ? ` · Suggested Vehicle: ${escapeHtml(res.recommendedVehicle.label)} (${res.recommendedVehicle.capacityUnits}u cap)` : ''}
      </div>
      <div class="toolbar mb-xs">
        ${top.route.avoidedHazards.length
          ? `<span class="badge badge-turmeric">Avoided: ${escapeHtml(top.route.avoidedHazards.join(', '))}</span>`
          : `<span class="badge badge-palm">Corridor clear in prototype</span>`}
        <span class="badge badge-river">${escapeHtml(top.route.routeSource || 'Prototype')}</span>
        <span class="badge badge-neutral">${escapeHtml(top.route.disclaimer)}</span>
      </div>
      ${splitHtml}
      <p class="text-sm mb-sm"><strong>Explanation:</strong> ${escapeHtml(res.explanation || top.reason)}</p>
      <div class="toolbar">
        <button id="console-propose-btn" type="button" class="btn btn-accent" ${canPropose && top.allocatableQty > 0 ? '' : 'disabled'}>
          ${icon('check', 15)}
          <span>Create Proposed Match (${top.allocatableQty} units)</span>
        </button>
        ${res.splitPlan?.needed && res.splitPlan.allocations.length > 1 ? `
          <button id="console-propose-split-btn" type="button" class="btn btn-primary" ${canPropose ? '' : 'disabled'}>
            ${icon('box', 15)}
            <span>Create Split Orders (${res.splitPlan.allocations.length} depots · ${res.splitPlan.totalPlannedQty}u)</span>
          </button>
        ` : ''}
        <span class="card-subtitle">No auto-dispatch. Coordinator confirmation required next.</span>
      </div>
    </div>
  `;
}
