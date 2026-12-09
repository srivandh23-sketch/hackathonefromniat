import { getAvailableStock, getStockStatus } from '../services/inventoryService.js';
import { hasPermission } from '../utils/permissions.js';
import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';
import { icon } from '../components/icons.js';

export const FIRESTORE_RULES_PREVIEW = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() { return request.auth != null; }
    function hasRole(r) { return isSignedIn() && request.auth.token.role == r; }
    function hasAnyRole(roles) { return isSignedIn() && request.auth.token.role in roles; }

    match /users/{userId} {
      allow read: if isSignedIn() && (request.auth.uid == userId || hasRole('Admin'));
      allow create, update: if isSignedIn() && request.auth.uid == userId
        && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['role']);
      allow write: if hasRole('Admin');
    }

    match /supplies/{supplyId} {
      allow read: if true;
      allow create, update: if hasAnyRole(['Supplier', 'Coordinator', 'Admin'])
        && request.resource.data.totalStock >= 0
        && request.resource.data.reservedStock >= 0
        && request.resource.data.reservedStock <= request.resource.data.totalStock;
    }

    match /reliefCentres/{centreId} {
      allow read: if true;
      allow write: if hasAnyRole(['Coordinator', 'Admin']);
    }

    match /hazards/{hazardId} {
      allow read: if true;
      allow write: if hasAnyRole(['Coordinator', 'Admin']) && request.resource.data.radiusKm <= 15;
    }
  }
}`;

const filterState = {
  search: '',
  category: 'ALL',
  stockStatus: 'ALL'
};

export function renderSuppliesWeatherPage(container, state, handlers) {
  const dict = I18N[state.lang];
  const canManageSupplies = hasPermission(state.role, 'manageSupplies');
  const canManageCentres = hasPermission(state.role, 'manageCentres');
  const canVerify = hasPermission(state.role, 'verifyCommunityReport');
  const w = state.weather;

  const filteredSupplies = state.supplies.filter((s) => {
    const matchesSearch =
      !filterState.search ||
      s.itemName.toLowerCase().includes(filterState.search) ||
      s.supplierName.toLowerCase().includes(filterState.search) ||
      s.supplierArea.toLowerCase().includes(filterState.search);
    const matchesCat = filterState.category === 'ALL' || s.category === filterState.category;
    const status = getStockStatus(s);
    const matchesStatus = filterState.stockStatus === 'ALL' || status === filterState.stockStatus;
    return matchesSearch && matchesCat && matchesStatus;
  });

  const checkedCount = state.checklist.filter((c) => c.checked).length;

  container.innerHTML = `
    <!-- A. SMART RESOURCE INVENTORY -->
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">${icon('box', 16)} Smart Resource Inventory (DEMO DATA)</h2>
          <p class="card-subtitle">Tracks Food, Water, Clothes, and First Aid with timestamps. Prevents negative stock and double allocation.</p>
        </div>
        <span class="badge badge-river">Supplier / Coordinator / Admin</span>
      </div>

      <div class="toolbar" style="margin-bottom:12px;">
        <div style="flex:1; min-width:190px;">
          <label for="sup-search" class="sr-only">Search supplies</label>
          <input id="sup-search" class="input" type="text" value="${escapeHtml(filterState.search)}" placeholder="Search item, supplier, or area..." />
        </div>
        <div>
          <label for="sup-cat-filter" class="sr-only">Filter category</label>
          <select id="sup-cat-filter" class="select" style="width:auto;">
            <option value="ALL" ${filterState.category === 'ALL' ? 'selected' : ''}>All Categories</option>
            <option value="Water" ${filterState.category === 'Water' ? 'selected' : ''}>Water</option>
            <option value="Food" ${filterState.category === 'Food' ? 'selected' : ''}>Food</option>
            <option value="Clothes" ${filterState.category === 'Clothes' ? 'selected' : ''}>Clothes</option>
            <option value="First Aid" ${filterState.category === 'First Aid' ? 'selected' : ''}>First Aid</option>
          </select>
        </div>
        <div>
          <label for="sup-status-filter" class="sr-only">Filter stock status</label>
          <select id="sup-status-filter" class="select" style="width:auto;">
            <option value="ALL" ${filterState.stockStatus === 'ALL' ? 'selected' : ''}>All Stock Statuses</option>
            <option value="In Stock" ${filterState.stockStatus === 'In Stock' ? 'selected' : ''}>In Stock</option>
            <option value="Low Stock" ${filterState.stockStatus === 'Low Stock' ? 'selected' : ''}>Low Stock</option>
            <option value="Out of Stock" ${filterState.stockStatus === 'Out of Stock' ? 'selected' : ''}>Out of Stock</option>
          </select>
        </div>
      </div>

      <div class="table-wrap" style="margin-bottom:14px;">
        <table>
          <thead>
            <tr>
              <th>Item Name</th>
              <th>Category</th>
              <th>Area</th>
              <th>Total</th>
              <th>Reserved</th>
              <th>Available</th>
              <th>Last Updated</th>
              <th>Status</th>
              <th>Replenish</th>
            </tr>
          </thead>
          <tbody>
            ${filteredSupplies.length ? filteredSupplies.map((s) => {
              const avail = getAvailableStock(s);
              const status = getStockStatus(s);
              const badge = status === 'In Stock' ? 'badge-palm' : status === 'Low Stock' ? 'badge-turmeric' : 'badge-alert';
              return `
                <tr>
                  <td><strong>${escapeHtml(s.itemName)}</strong><br/><span class="card-subtitle">${escapeHtml(s.supplierName)}</span></td>
                  <td>${escapeHtml(s.category)}</td>
                  <td>${escapeHtml(s.supplierArea)}</td>
                  <td>${s.totalStock}</td>
                  <td>${s.reservedStock}</td>
                  <td><strong>${avail}</strong></td>
                  <td>${escapeHtml(s.updatedAt)}</td>
                  <td><span class="badge ${badge}">${escapeHtml(status)}</span></td>
                  <td>
                    <button type="button" class="btn btn-secondary btn-sm sup-restock-btn" data-id="${s.id}" ${canManageSupplies ? '' : 'disabled'}>+10 Restock</button>
                  </td>
                </tr>
              `;
            }).join('') : `<tr><td colspan="9" class="card-subtitle">${escapeHtml(dict.emptySupplies)}</td></tr>`}
          </tbody>
        </table>
      </div>

      <form id="add-supply-form" class="card-sub">
        <strong style="display:block; margin-bottom:8px;">Add Supply Offer / Inventory Listing</strong>
        <div class="grid-3">
          <div class="form-row">
            <label for="add-sup-name">Item Name</label>
            <input id="add-sup-name" class="input" type="text" required maxlength="60" placeholder="e.g., Clean Water Packs" />
          </div>
          <div class="form-row">
            <label for="add-sup-cat">Category</label>
            <select id="add-sup-cat" class="select">
              <option value="Water">Water</option>
              <option value="Food">Food</option>
              <option value="Clothes">Clothes</option>
              <option value="First Aid">First Aid</option>
            </select>
          </div>
          <div class="form-row">
            <label for="add-sup-area">Supplier Area</label>
            <input id="add-sup-area" class="input" type="text" required maxlength="40" placeholder="e.g., Guindy" />
          </div>
        </div>
        <div class="toolbar">
          <div class="form-row" style="width:160px; margin-bottom:0;">
            <label for="add-sup-qty">Initial Stock Quantity</label>
            <input id="add-sup-qty" class="input" type="number" min="1" max="1000" value="40" required />
          </div>
          <button type="submit" class="btn btn-primary" style="align-self:flex-end;" ${canManageSupplies ? '' : 'disabled title="Supplier, Coordinator, or Admin role required"'}>Add Supply Listing</button>
        </div>
      </form>
    </div>

    <!-- B. RELIEF CENTRE MANAGEMENT -->
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">${icon('building', 16)} Relief Centre Management</h3>
          <p class="card-subtitle">Verified centres show public address, facilities, accessibility, and capacity. Unverified capacity remains hidden.</p>
        </div>
        <span class="badge badge-palm">Coordinator Updates</span>
      </div>
      <div class="grid-2">
        ${state.reliefCentres.map((c) => {
          const statusBadge = c.status === 'Open' ? 'badge-palm' : c.status === 'Near Capacity' ? 'badge-turmeric' : 'badge-alert';
          return `
            <article class="card-sub">
              <div class="toolbar" style="justify-content:space-between; margin-bottom:6px;">
                <strong>${escapeHtml(c.name)}</strong>
                <div class="toolbar">
                  <span class="badge ${c.verified ? 'badge-palm' : 'badge-turmeric'}">${c.verified ? 'Verified' : 'Unverified'}</span>
                  <span class="badge ${statusBadge}">${escapeHtml(c.status)}</span>
                </div>
              </div>
              <div class="agent-kv"><strong>Public Address:</strong> ${escapeHtml(c.publicAddress || c.area)}</div>
              <div class="agent-kv"><strong>Facilities:</strong> ${escapeHtml((c.facilities || []).join(', '))}</div>
              <div class="agent-kv"><strong>Accessibility:</strong> ${escapeHtml(c.accessibility || 'Standard entry')}</div>
              <div class="agent-kv" style="margin-bottom:8px;">
                <strong>Capacity:</strong> ${c.verified ? `${c.occupancy} / ${c.capacity} people` : 'Hidden until coordinator verification'} ·
                <strong>Updated:</strong> ${escapeHtml(c.updatedAt || 'Today')}
              </div>
              <div class="toolbar">
                <button type="button" class="btn btn-secondary btn-sm rc-cycle-status-btn" data-id="${c.id}" ${canManageCentres ? '' : 'disabled'}>Cycle Status</button>
                ${!c.verified ? `<button type="button" class="btn btn-accent btn-sm rc-verify-btn" data-id="${c.id}" ${canManageCentres ? '' : 'disabled'}>Verify Centre</button>` : ''}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </div>

    <!-- C. RELIEF REQUESTS + D. WEATHER MONITOR -->
    <div class="grid-2" style="margin-bottom:16px;">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Submit Help Request</h3>
            <p class="card-subtitle">Approximate public area and landmark only (no personal addresses or phone numbers).</p>
          </div>
          <span class="badge badge-river">Recalculates Swarm</span>
        </div>
        <form id="relief-request-form">
          <div class="grid-2">
            <div class="form-row">
              <label for="new-req-item">Required Item</label>
              <select id="new-req-item" class="select">
                <option value="water_packs|Clean Water Packs|Water">Clean Water Packs (Water)</option>
                <option value="food_kits|Emergency Food Kits|Food">Emergency Food Kits (Food)</option>
                <option value="clothes_kits|Warm Clothes & Blankets|Clothes">Warm Clothes &amp; Blankets (Clothes)</option>
                <option value="med_kits|First Aid Kits|First Aid">First Aid Kits (First Aid)</option>
              </select>
            </div>
            <div class="form-row">
              <label for="new-req-qty">Quantity</label>
              <input id="new-req-qty" class="input" type="number" min="1" max="1000" value="30" required />
            </div>
          </div>
          <div class="grid-2">
            <div class="form-row">
              <label for="new-req-priority">Priority</label>
              <select id="new-req-priority" class="select">
                <option value="High">High</option>
                <option value="Medium" selected>Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div class="form-row">
              <label for="new-req-area">Approximate Area</label>
              <input id="new-req-area" class="input" type="text" required maxlength="60" placeholder="e.g., Velachery South Sector" />
            </div>
          </div>
          <div class="grid-2">
            <div class="form-row">
              <label for="new-req-landmark">Public Landmark</label>
              <input id="new-req-landmark" class="input" type="text" required maxlength="60" placeholder="e.g., Near Community School Gate" />
            </div>
            <div class="form-row">
              <label for="new-req-lat">Approx. Latitude / Longitude</label>
              <div style="display:flex; gap:6px;">
                <input id="new-req-lat" class="input" type="number" step="0.001" value="12.981" required aria-label="Approximate latitude" />
                <input id="new-req-lng" class="input" type="number" step="0.001" value="80.218" required aria-label="Approximate longitude" />
              </div>
            </div>
          </div>
          <div class="form-row">
            <label for="new-req-desc">Notes</label>
            <input id="new-req-desc" class="input" type="text" maxlength="120" placeholder="Short logistics notes (sanitized)" />
          </div>
          <button type="submit" class="btn btn-primary">Submit Relief Request</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('cloudRain', 16)} Nimbus Weather Monitor (Open-Meteo)</h3>
            <p class="card-subtitle">Source: ${escapeHtml(w.source)} · Fetched: ${escapeHtml(w.fetchedAt)}</p>
          </div>
          <span class="badge ${w.riskLevel === 'HIGH' ? 'badge-alert' : w.riskLevel === 'MODERATE' ? 'badge-turmeric' : 'badge-palm'}">${escapeHtml(w.riskLevel)} RISK</span>
        </div>
        <div class="toolbar" style="margin-bottom:12px;">
          <button id="weather-fetch-btn" type="button" class="btn btn-primary" ${state.weatherLoading ? 'disabled' : ''}>
            ${icon('refresh', 15)}
            <span>${state.weatherLoading ? 'Fetching...' : 'Fetch Live Weather'}</span>
          </button>
          <button id="weather-demo-toggle" type="button" class="btn btn-secondary" aria-pressed="${state.demoWeatherMode}">
            Offline / DEMO Fallback: ${state.demoWeatherMode ? 'ON' : 'OFF'}
          </button>
        </div>
        <div class="grid-2" style="gap:8px; margin-bottom:10px;">
          <div class="card-sub"><strong>Temperature</strong><br/>${w.temperatureC} °C</div>
          <div class="card-sub"><strong>Rainfall</strong><br/>${w.rainfallMm} mm</div>
          <div class="card-sub"><strong>Wind Speed</strong><br/>${w.windKmh} km/h</div>
          <div class="card-sub"><strong>Precip. Probability</strong><br/>${w.precipProb}%</div>
        </div>
        <div class="notice-box">${escapeHtml(w.forecastSummary)}${w.lastSuccessAt ? ` Last live update: ${escapeHtml(w.lastSuccessAt)}.` : ''}</div>
      </div>
    </div>

    <!-- E. ALERTS (STRICTLY SEPARATED) -->
    <div class="grid-2" style="margin-bottom:16px;">
      <div class="card alert-official">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('alert', 16)} Official Notices (Sample Mode Only)</h3>
            <p class="card-subtitle">Clearly labelled sample records — never invented live alerts.</p>
          </div>
          <span class="badge badge-palm">SAMPLE ONLY</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${state.alerts.map((a) => `
            <div class="card-sub">
              <div class="toolbar" style="justify-content:space-between; margin-bottom:4px;">
                <strong>${escapeHtml(a.authority)}</strong>
                <span class="badge ${a.severity === 'HIGH' ? 'badge-alert' : a.severity === 'MODERATE' ? 'badge-turmeric' : 'badge-palm'}">${escapeHtml(a.severity)}</span>
              </div>
              <div class="agent-kv">${escapeHtml(a.message)}</div>
              <div class="card-subtitle">${escapeHtml(a.issuedAt)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card alert-community">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('flag', 16)} Community Reports (Separate Feed)</h3>
            <p class="card-subtitle">Unverified user observations kept strictly separate from sample official notices.</p>
          </div>
          <span class="badge badge-turmeric">COMMUNITY</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:10px;">
          ${state.communityReports.map((c) => `
            <div class="card-sub">
              <div class="toolbar" style="justify-content:space-between; margin-bottom:4px;">
                <strong>${escapeHtml(c.area)}</strong>
                <span class="badge ${c.verified ? 'badge-palm' : 'badge-turmeric'}">${c.verified ? 'Verified' : 'Unverified'}</span>
              </div>
              <div class="agent-kv" style="margin-bottom:6px;">${escapeHtml(c.text)}</div>
              <div class="toolbar" style="justify-content:space-between;">
                <span class="card-subtitle">${escapeHtml(c.submittedAt)} · Flags: ${c.flaggedCount}</span>
                <div class="toolbar">
                  <button type="button" class="btn btn-secondary btn-sm comm-flag-btn" data-id="${c.id}">${icon('flag', 13)} Report Inaccurate Listing</button>
                  ${canVerify && !c.verified ? `<button type="button" class="btn btn-accent btn-sm comm-verify-btn" data-id="${c.id}">Verify</button>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        <form id="comm-report-form" class="toolbar">
          <div style="flex:1;">
            <label for="comm-report-input" class="sr-only">Add community observation</label>
            <input id="comm-report-input" class="input" type="text" required maxlength="120" placeholder="Add sanitized road or supply observation..." />
          </div>
          <button type="submit" class="btn btn-secondary btn-sm">Submit Report</button>
        </form>
      </div>
    </div>

    <!-- F. PREPAREDNESS CHECKLIST + FIRESTORE RULES PREVIEW -->
    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Preparedness Checklist</h3>
          <span class="badge badge-palm">${checkedCount} / ${state.checklist.length} Ready</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${state.checklist.map((item) => `
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
              <input type="checkbox" class="prep-item-chk" data-id="${item.id}" ${item.checked ? 'checked' : ''} />
              <span>${escapeHtml(item.label)}</span>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Firestore Security Rules (<code>firestore.rules</code>)</h3>
            <p class="card-subtitle">Role-based access control and zero-negative-stock invariants.</p>
          </div>
          <div class="toolbar">
            <button id="rules-copy-btn" type="button" class="btn btn-secondary btn-sm">${icon('copy', 14)} Copy</button>
            <button id="rules-dl-btn" type="button" class="btn btn-primary btn-sm">${icon('download', 14)} Download</button>
          </div>
        </div>
        <pre class="code-preview">${escapeHtml(FIRESTORE_RULES_PREVIEW)}</pre>
      </div>
    </div>
  `;

  container.querySelector('#sup-search').addEventListener('input', (e) => {
    filterState.search = e.target.value.toLowerCase();
    renderSuppliesWeatherPage(container, state, handlers);
  });
  container.querySelector('#sup-cat-filter').addEventListener('change', (e) => {
    filterState.category = e.target.value;
    renderSuppliesWeatherPage(container, state, handlers);
  });
  container.querySelector('#sup-status-filter').addEventListener('change', (e) => {
    filterState.stockStatus = e.target.value;
    renderSuppliesWeatherPage(container, state, handlers);
  });
  container.querySelectorAll('.sup-restock-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onRestockSupply(btn.dataset.id, 10));
  });
  container.querySelector('#add-supply-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handlers.onAddSupply({
      itemName: container.querySelector('#add-sup-name').value,
      category: container.querySelector('#add-sup-cat').value,
      supplierArea: container.querySelector('#add-sup-area').value,
      totalStock: Number(container.querySelector('#add-sup-qty').value)
    });
  });

  container.querySelectorAll('.rc-cycle-status-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onCycleCentreStatus(btn.dataset.id));
  });
  container.querySelectorAll('.rc-verify-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onVerifyCentre(btn.dataset.id));
  });

  container.querySelector('#relief-request-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const [itemKey, itemName, category] = container.querySelector('#new-req-item').value.split('|');
    handlers.onSubmitRequest({
      itemKey,
      itemName,
      category,
      qty: Number(container.querySelector('#new-req-qty').value),
      priority: container.querySelector('#new-req-priority').value,
      area: container.querySelector('#new-req-area').value,
      landmark: container.querySelector('#new-req-landmark').value,
      lat: Number(container.querySelector('#new-req-lat').value),
      lng: Number(container.querySelector('#new-req-lng').value),
      description: container.querySelector('#new-req-desc').value
    });
  });

  container.querySelector('#weather-fetch-btn').addEventListener('click', handlers.onFetchWeather);
  container.querySelector('#weather-demo-toggle').addEventListener('click', handlers.onToggleDemoWeather);

  container.querySelectorAll('.comm-flag-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onFlagCommunity(btn.dataset.id));
  });
  container.querySelectorAll('.comm-verify-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onVerifyCommunity(btn.dataset.id));
  });
  container.querySelector('#comm-report-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = container.querySelector('#comm-report-input');
    handlers.onAddCommunityReport(input.value);
    input.value = '';
  });

  container.querySelectorAll('.prep-item-chk').forEach((chk) => {
    chk.addEventListener('change', () => handlers.onToggleChecklist(chk.dataset.id, chk.checked));
  });

  container.querySelector('#rules-copy-btn').addEventListener('click', handlers.onCopyRules);
  container.querySelector('#rules-dl-btn').addEventListener('click', handlers.onDownloadRules);
}
