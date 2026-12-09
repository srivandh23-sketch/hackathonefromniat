import { ORDER_STATUS } from '../services/orderService.js';
import { hasPermission } from '../utils/permissions.js';
import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';
import { icon } from '../components/icons.js';

export function renderOrdersFleetPage(container, state, mapService, handlers) {
  const dict = I18N[state.lang];
  const canOptIn = hasPermission(state.role, 'volunteerGpsOptIn');
  const canEditVolunteer = hasPermission(state.role, 'updateVolunteerProfile');
  const canVerifyVol = hasPermission(state.role, 'verifyCommunityReport');
  const activeTransit = state.deliveryOrders.find((o) => o.status === ORDER_STATUS.IN_TRANSIT);

  const steps = [
    ORDER_STATUS.PROPOSED,
    ORDER_STATUS.CONFIRMED,
    ORDER_STATUS.ACCEPTED,
    ORDER_STATUS.IN_TRANSIT,
    ORDER_STATUS.DELIVERED
  ];

  let gpsText = 'Telemetry OFF';
  let gpsBadge = 'badge-neutral';
  if (state.gpsOptIn && activeTransit) {
    const pos = mapService.interpolateWaypoints(activeTransit.waypoints, activeTransit.vehicleProgress || 0);
    gpsText = `Sharing Approx. Zone (${pos[0].toFixed(2)}, ${pos[1].toFixed(2)}) for ${activeTransit.id}`;
    gpsBadge = 'badge-palm';
  } else if (state.gpsOptIn) {
    gpsText = 'Armed — Shares only while an order is IN TRANSIT';
    gpsBadge = 'badge-turmeric';
  }

  container.innerHTML = `
    <!-- Delivery Orders Pipeline -->
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">Delivery Orders &amp; Human-Confirmed Dispatch</h2>
          <p class="card-subtitle">Every step requires human confirmation: Proposed Match → Coordinator CONFIRMS → Volunteer Accepts/Declines → In Transit → Delivered.</p>
        </div>
        <span class="badge badge-river">${escapeHtml(dict.verifyAuthorities)}</span>
      </div>

      <!-- Volunteer GPS Opt-In Privacy Panel -->
      <div class="rec-highlight" style="margin-bottom:14px;">
        <div class="toolbar" style="justify-content:space-between;">
          <div>
            <strong>${icon('pin', 15)} Volunteer Position Opt-In (Active Delivery Only)</strong>
            <p class="card-subtitle" style="margin-top:4px;">
              Shares approximate zone ONLY with explicit volunteer opt-in while an order is <strong>IN TRANSIT</strong>. Stops automatically on <strong>DELIVERED</strong> or decline. Never shows phone, email, or home address.
            </p>
          </div>
          <div class="toolbar">
            <button id="orders-gps-optin-btn" type="button" class="btn btn-primary" aria-pressed="${state.gpsOptIn}" ${canOptIn ? '' : 'disabled title="Volunteer or Admin role required"'}>
              GPS Opt-In: ${state.gpsOptIn ? 'ON' : 'OFF'}
            </button>
            <span class="badge ${gpsBadge}" id="orders-gps-badge">${escapeHtml(gpsText)}</span>
          </div>
        </div>
      </div>

      <div class="grid-2">
        ${state.deliveryOrders.length ? state.deliveryOrders.map((o) => {
          const curIdx = steps.indexOf(o.status);
          const isTerminalFail = o.status === ORDER_STATUS.REJECTED || o.status === ORDER_STATUS.DECLINED;
          const pipeline = steps.map((s, idx) => {
            const cls = isTerminalFail ? '' : idx < curIdx ? 'done' : idx === curIdx ? 'current' : '';
            return `<span class="pipe-step ${cls}">${escapeHtml(s)}</span>`;
          }).join('<span aria-hidden="true">→</span>');

          let actions = '';
          if (o.status === ORDER_STATUS.PROPOSED) {
            actions = `
              <button type="button" class="btn btn-accent btn-sm order-act-btn" data-id="${o.id}" data-act="confirm" ${hasPermission(state.role, 'confirmOrder') ? '' : 'disabled'}>Coordinator CONFIRMS</button>
              <button type="button" class="btn btn-danger btn-sm order-act-btn" data-id="${o.id}" data-act="reject" ${hasPermission(state.role, 'rejectOrder') ? '' : 'disabled'}>Coordinator REJECTS</button>
            `;
          } else if (o.status === ORDER_STATUS.CONFIRMED) {
            actions = `
              <button type="button" class="btn btn-accent btn-sm order-act-btn" data-id="${o.id}" data-act="accept" ${hasPermission(state.role, 'acceptDeclineOrder') ? '' : 'disabled'}>Volunteer ACCEPTS</button>
              <button type="button" class="btn btn-danger btn-sm order-act-btn" data-id="${o.id}" data-act="decline" ${hasPermission(state.role, 'acceptDeclineOrder') ? '' : 'disabled'}>Volunteer DECLINES</button>
            `;
          } else if (o.status === ORDER_STATUS.ACCEPTED) {
            actions = `<button type="button" class="btn btn-primary btn-sm order-act-btn" data-id="${o.id}" data-act="startTransit" ${hasPermission(state.role, 'updateDeliveryTransit') ? '' : 'disabled'}>Start Transit</button>`;
          } else if (o.status === ORDER_STATUS.IN_TRANSIT) {
            actions = `<button type="button" class="btn btn-accent btn-sm order-act-btn" data-id="${o.id}" data-act="markDelivered" ${hasPermission(state.role, 'updateDeliveryTransit') ? '' : 'disabled'}>Mark Delivered</button>`;
          }

          return `
            <article class="card-sub">
              <div class="card-header">
                <div>
                  <strong>${escapeHtml(o.id)} — ${escapeHtml(o.supplierName)} → ${escapeHtml(o.destinationArea)}</strong>
                  <div class="card-subtitle">${o.qty} x ${escapeHtml(o.itemName)} · ${o.distanceKm} km (~${o.etaMin} min)</div>
                </div>
                <span class="badge ${o.status === ORDER_STATUS.DELIVERED ? 'badge-palm' : isTerminalFail ? 'badge-alert' : 'badge-turmeric'}">${escapeHtml(o.status)}</span>
              </div>
              <div class="step-pipeline">${pipeline}</div>
              <div class="agent-kv" style="margin-bottom:8px;">
                <strong>Vehicle (DEMO):</strong> ${escapeHtml(o.vehicleId)} (${Math.round((o.vehicleProgress || 0) * 100)}% progress)
                ${o.avoidedHazards?.length ? ` · <strong>Avoided:</strong> ${escapeHtml(o.avoidedHazards.join(', '))}` : ''}
              </div>
              <div class="toolbar" style="margin-bottom:8px;">${actions || '<span class="card-subtitle">Order closed.</span>'}</div>
              <div class="card-subtitle">${o.history.map(escapeHtml).join(' | ')}</div>
            </article>
          `;
        }).join('') : `<p class="card-subtitle">${escapeHtml(dict.emptyOrders)}</p>`}
      </div>
    </div>

    <!-- Simulated Fleet Tracker + Volunteer Connect -->
    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('truck', 16)} Simulated Fleet Tracker (DEMO)</h3>
            <p class="card-subtitle">Vehicle movement is simulated in DEMO mode along planned corridors.</p>
          </div>
          <span class="badge badge-turmeric">DEMO DATA</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Capacity</th>
                <th>Status</th>
                <th>Approx. Zone</th>
              </tr>
            </thead>
            <tbody>
              ${state.vehicles.map((v) => {
                const badge = v.status === 'Delivered' ? 'badge-palm' : v.status === 'En Route' ? 'badge-turmeric' : 'badge-neutral';
                return `
                  <tr>
                    <td><strong>${escapeHtml(v.label)}</strong><br/><span class="card-subtitle">${escapeHtml(v.id)}</span></td>
                    <td>${v.capacityUnits} units</td>
                    <td><span class="badge ${badge}">${escapeHtml(v.status)}</span></td>
                    <td>${v.lat.toFixed(3)}, ${v.lng.toFixed(3)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('users', 16)} Volunteer Connect</h3>
            <p class="card-subtitle">Public service area and category only. No personal phone, email, or home address is published.</p>
          </div>
          <span class="badge badge-palm">Privacy Guarded</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:12px;">
          ${state.volunteers.map((vol) => `
            <div class="card-sub">
              <div class="toolbar" style="justify-content:space-between; margin-bottom:4px;">
                <strong>${escapeHtml(vol.codename)}</strong>
                <div class="toolbar">
                  <span class="badge ${vol.verified ? 'badge-palm' : 'badge-turmeric'}">${vol.verified ? 'Verified' : 'Pending Check'}</span>
                  <span class="badge badge-neutral">${escapeHtml(vol.availability)}</span>
                </div>
              </div>
              <div class="agent-kv">
                <strong>Service Area:</strong> ${escapeHtml(vol.serviceArea)} (${vol.serviceRadiusKm} km) ·
                <strong>Support:</strong> ${escapeHtml(vol.supportCategory)}
              </div>
              <div class="toolbar" style="margin-top:8px;">
                <button type="button" class="btn btn-secondary btn-sm vol-toggle-avail-btn" data-id="${vol.id}" ${canEditVolunteer ? '' : 'disabled'}>
                  Toggle Availability
                </button>
                ${canVerifyVol && !vol.verified ? `<button type="button" class="btn btn-accent btn-sm vol-verify-btn" data-id="${vol.id}">Verify Volunteer</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>

        <form id="volunteer-profile-form" class="card-sub">
          <strong style="display:block; margin-bottom:8px;">Register / Update Volunteer Profile (Public Fields Only)</strong>
          <div class="grid-3">
            <div class="form-row">
              <label for="vol-codename">Display Codename</label>
              <input id="vol-codename" class="input" type="text" required maxlength="50" placeholder="e.g., Volunteer Unit V-30" />
            </div>
            <div class="form-row">
              <label for="vol-area">Approx. Service Area</label>
              <input id="vol-area" class="input" type="text" required maxlength="50" placeholder="e.g., Velachery Sector" />
            </div>
            <div class="form-row">
              <label for="vol-category">Support Category</label>
              <select id="vol-category" class="select">
                <option value="Transport & Delivery">Transport &amp; Delivery</option>
                <option value="First Aid Support">First Aid Support</option>
                <option value="Shelter Logistics">Shelter Logistics</option>
              </select>
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-sm" ${canEditVolunteer ? '' : 'disabled title="Volunteer, Coordinator, or Admin role required"'}>Save Volunteer Profile</button>
        </form>
      </div>
    </div>
  `;

  container.querySelector('#orders-gps-optin-btn').addEventListener('click', handlers.onToggleGpsOptIn);
  container.querySelectorAll('.order-act-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onOrderAction(btn.dataset.id, btn.dataset.act));
  });
  container.querySelectorAll('.vol-toggle-avail-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onToggleVolunteerAvailability(btn.dataset.id));
  });
  container.querySelectorAll('.vol-verify-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onVerifyVolunteer(btn.dataset.id));
  });
  container.querySelector('#volunteer-profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handlers.onAddVolunteer({
      codename: container.querySelector('#vol-codename').value,
      serviceArea: container.querySelector('#vol-area').value,
      supportCategory: container.querySelector('#vol-category').value
    });
  });
}
