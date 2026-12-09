import { getAvailableStock } from '../services/inventoryService.js';
import { hasPermission } from '../utils/permissions.js';
import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';
import { icon } from '../components/icons.js';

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
    <!-- Hero Overview Strip -->
    <section class="hero-panel" aria-label="Operations overview">
      <div>
        <h2 class="hero-title">${escapeHtml(dict.heroTitle)}</h2>
        <p class="hero-copy">${escapeHtml(dict.heroCopy)}</p>
      </div>
      <span class="badge badge-turmeric">${escapeHtml(dict.prototypeBanner)}</span>
    </section>

    <!-- Top Summary KPI Cards -->
    <div class="kpi-grid" aria-label="Operational summary metrics">
      <div class="kpi-card"><div class="kpi-label">Active Requests</div><div class="kpi-value">${state.requests.length}</div><div class="kpi-meta">DEMO DATA</div></div>
      <div class="kpi-card"><div class="kpi-label">Available Supply Units</div><div class="kpi-value">${totalAvailable}</div><div class="kpi-meta">Unreserved Stock</div></div>
      <div class="kpi-card"><div class="kpi-label">Regional Shortages</div><div class="kpi-value">${regionalShortages}</div><div class="kpi-meta">${regionalShortages ? 'Shortage flagged' : 'Covered'}</div></div>
      <div class="kpi-card"><div class="kpi-label">Relief Centres</div><div class="kpi-value">${state.reliefCentres.length}</div><div class="kpi-meta">${state.reliefCentres.filter((c) => c.verified).length} Verified</div></div>
      <div class="kpi-card"><div class="kpi-label">Idle Vehicles</div><div class="kpi-value">${idleVehicles} / ${state.vehicles.length}</div><div class="kpi-meta">Simulated Fleet</div></div>
      <div class="kpi-card"><div class="kpi-label">En Route Deliveries</div><div class="kpi-value">${activeDeliveries}</div><div class="kpi-meta">Human Confirmed</div></div>
    </div>

    <!-- Request Selector, Radius Filter & Orchestration Trigger -->
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Swarm Console — Orchestration Controls</h3>
          <p class="card-subtitle">Rule-based prototype, not a trained AI model. Modules are ready for future AI integration.</p>
        </div>
        <span class="badge badge-river">${escapeHtml(dict.verifyAuthorities)}</span>
      </div>

      <div class="toolbar" style="margin-bottom:12px;">
        <div style="flex:1; min-width:260px;">
          <label for="console-req-select" style="display:block; font-size:0.8rem; font-weight:700; margin-bottom:4px;">Request Selector</label>
          <select id="console-req-select" class="select">
            ${state.requests.map((r) => `
              <option value="${escapeHtml(r.id)}" ${r.id === state.selectedRequestId ? 'selected' : ''}>
                [${escapeHtml(r.priority)}] ${escapeHtml(r.area)} — ${r.qty} x ${escapeHtml(r.itemName)}
              </option>
            `).join('')}
          </select>
        </div>

        <div>
          <span style="display:block; font-size:0.8rem; font-weight:700; margin-bottom:4px;">Distance Radius Filter</span>
          <div class="pill-group" role="group" aria-label="Search radius filter">
            ${[5, 10, 25].map((km) => `
              <button type="button" class="pill-btn console-radius-btn ${state.selectedRadiusKm === km ? 'active' : ''}" data-radius="${km}">${km} km</button>
            `).join('')}
          </div>
        </div>

        <div style="align-self:flex-end;">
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

    <!-- Top Recommendation & Candidate Comparison -->
    <div class="grid-2" style="margin-bottom:16px;">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Chief Recommendation</h3>
          <span class="badge badge-river">Human Approval Required</span>
        </div>
        ${res && res.topRecommendation ? (() => {
          const top = res.topRecommendation;
          return `
            <div class="rec-highlight">
              <div class="toolbar" style="justify-content:space-between; margin-bottom:8px;">
                <strong style="font-size:1.02rem;">${escapeHtml(top.supplierName)}</strong>
                <span class="badge badge-palm">Score: ${top.score} / 100</span>
              </div>
              <div class="grid-2" style="gap:8px; margin-bottom:10px; font-size:0.86rem;">
                <div><strong>Available Stock:</strong> ${top.availableStock}</div>
                <div><strong>Requested Qty:</strong> ${top.requestedQty}</div>
                <div><strong>Remaining After Match:</strong> ${top.remainingAfterAllocation}</div>
                <div><strong>Destination:</strong> ${escapeHtml(res.request.area)}</div>
                <div><strong>Route Distance:</strong> ${top.route.distanceKm} km</div>
                <div><strong>Estimated ETA:</strong> ~${top.route.etaMin} min</div>
              </div>
              <div class="toolbar" style="margin-bottom:8px;">
                ${top.route.avoidedHazards.length
                  ? `<span class="badge badge-turmeric">Avoided: ${escapeHtml(top.route.avoidedHazards.join(', '))}</span>`
                  : `<span class="badge badge-palm">Corridor clear in prototype</span>`}
                <span class="badge badge-neutral">${escapeHtml(top.route.disclaimer)}</span>
              </div>
              <p style="margin:0 0 10px; font-size:0.86rem;"><strong>Explanation:</strong> ${escapeHtml(res.explanation || top.reason)}</p>
              <div class="toolbar">
                <button id="console-propose-btn" type="button" class="btn btn-accent" ${canPropose && top.allocatableQty > 0 ? '' : 'disabled'}>
                  ${icon('check', 15)}
                  <span>Create Proposed Match (${top.allocatableQty} units)</span>
                </button>
                <span class="card-subtitle">No auto-dispatch. Coordinator confirmation required next.</span>
              </div>
            </div>
          `;
        })() : `<p class="card-subtitle">Click "${escapeHtml(dict.runSwarm)}" to rank suppliers and calculate hazard-avoidance detours.</p>`}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Ranked Supplier Options</h3>
          <span class="badge badge-neutral">${res ? res.rankedRecommendations.length : 0} candidates</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Stock</th>
                <th>Dist / ETA</th>
                <th>Safety</th>
                <th>Score</th>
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

    <!-- 5 Modular Agent Cards -->
    <div class="card" style="margin-bottom:16px;">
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
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                <div>
                  <strong style="font-size:0.9rem;">${escapeHtml(c.title)}</strong>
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

    <!-- Timestamped Agent Reasoning Log -->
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
  container.querySelector('#console-clear-log-btn').addEventListener('click', handlers.onClearLog);
}
