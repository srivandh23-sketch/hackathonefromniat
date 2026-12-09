import { hasPermission } from '../utils/permissions.js';
import { getAvailableStock } from '../services/inventoryService.js';
import { haversineKm } from '../utils/distance.js';
import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';
import { icon } from '../components/icons.js';

/**
 * Renders the Leaflet + OpenStreetMap tactical map and synchronized keyboard-accessible directory.
 */
export function renderTacticalMapPage(container, state, mapService, handlers) {
  const dict = I18N[state.lang];
  const canHazard = hasPermission(state.role, 'placeHazard');
  const directoryRows = buildDirectoryRows(state, mapService);
  const pendingLat = state.pendingHazardCoords ? state.pendingHazardCoords.lat : 13.0213;
  const pendingLng = state.pendingHazardCoords ? state.pendingHazardCoords.lng : 80.2231;

  container.innerHTML = `
    <div class="card mb-md">
      <div class="card-header">
        <div>
          <h2 class="card-title">${icon('map', 16)} ${escapeHtml(dict.mapTitle)}</h2>
          <p class="card-subtitle">Approximate public zones only. Planned corridors require local authority verification.</p>
        </div>
        <span class="badge badge-river">${escapeHtml(dict.verifyAuthorities)}</span>
      </div>

      <div class="toolbar mb-sm">
        <div class="flex-row gap-xs flex-1 min-w-md">
          <label for="map-search-input" class="sr-only">Search area or landmark</label>
          <input id="map-search-input" class="input" type="text" placeholder="Search area (Velachery, Adyar, Guindy, Tambaram)..." />
          <button id="map-search-btn" type="button" class="btn btn-primary">${icon('search', 14)} Search</button>
        </div>
        <div>
          <label for="map-cat-filter" class="sr-only">Category filter</label>
          <select id="map-cat-filter" class="select w-auto">
            <option value="ALL" ${state.mapCategoryFilter === 'ALL' ? 'selected' : ''}>All Layers</option>
            <option value="centres" ${state.mapCategoryFilter === 'centres' ? 'selected' : ''}>Relief Centres</option>
            <option value="depots" ${state.mapCategoryFilter === 'depots' ? 'selected' : ''}>Supply Points</option>
            <option value="requests" ${state.mapCategoryFilter === 'requests' ? 'selected' : ''}>Request Areas</option>
            <option value="volunteers" ${state.mapCategoryFilter === 'volunteers' ? 'selected' : ''}>Volunteer Service Areas</option>
            <option value="hazards" ${state.mapCategoryFilter === 'hazards' ? 'selected' : ''}>Hazard Zones</option>
            <option value="routes" ${state.mapCategoryFilter === 'routes' ? 'selected' : ''}>Planned Routes</option>
            <option value="vehicles" ${state.mapCategoryFilter === 'vehicles' ? 'selected' : ''}>Simulated Vehicles</option>
          </select>
        </div>
        <div>
          <label for="map-radius-filter" class="sr-only">Distance filter</label>
          <select id="map-radius-filter" class="select w-auto">
            <option value="ALL" ${state.mapRadiusFilterKm === 'ALL' ? 'selected' : ''}>Any Distance</option>
            <option value="5" ${String(state.mapRadiusFilterKm) === '5' ? 'selected' : ''}>Within 5 km</option>
            <option value="10" ${String(state.mapRadiusFilterKm) === '10' ? 'selected' : ''}>Within 10 km</option>
            <option value="25" ${String(state.mapRadiusFilterKm) === '25' ? 'selected' : ''}>Within 25 km</option>
          </select>
        </div>
        <button id="map-geolocate-btn" type="button" class="btn btn-secondary">${icon('pin', 14)} Use My Location</button>
        <button id="map-place-hazard-btn" type="button" class="btn btn-danger" aria-pressed="${state.placeHazardMode}" ${canHazard ? '' : 'disabled title="Coordinator or Admin role required"'}>
          ${icon('alert', 14)} ${state.placeHazardMode ? 'Cancel Map Click (Esc)' : 'Click Map for Hazard Coords'}
        </button>
      </div>

      <form id="map-manual-area-form" class="toolbar card-sub mb-sm">
        <span class="text-sm"><strong>Manual Area Entry:</strong></span>
        <div>
          <label for="map-manual-label" class="sr-only">Area Name</label>
          <input id="map-manual-label" class="input w-160" type="text" placeholder="Area name (optional)" value="${escapeHtml(state.mapCenter.label)}" />
        </div>
        <div>
          <label for="map-manual-lat" class="sr-only">Manual Latitude</label>
          <input id="map-manual-lat" class="input w-120" type="number" step="0.0001" value="${state.mapCenter.lat}" required />
        </div>
        <div>
          <label for="map-manual-lng" class="sr-only">Manual Longitude</label>
          <input id="map-manual-lng" class="input w-120" type="number" step="0.0001" value="${state.mapCenter.lng}" required />
        </div>
        <button type="submit" class="btn btn-secondary btn-sm">Set Map Center</button>
      </form>

      <div id="map-privacy-notice" class="notice-box mb-sm" aria-live="polite">
        ${state.placeHazardMode
          ? 'Hazard coordinate picker active: click anywhere on the map to prefill the Hazard Form below (press Esc to cancel).'
          : 'Privacy guard: request and volunteer markers show approximate public zones only (no phone numbers, emails, or home addresses).'}
      </div>

      <fieldset class="fieldset-box mb-sm">
        <legend class="legend-title">Map Layer Toggles</legend>
        <div class="toolbar">
          ${[
            ['centres', 'Relief Centres'],
            ['depots', 'Supply Points'],
            ['requests', 'Request Areas'],
            ['volunteers', 'Volunteer Areas'],
            ['hazards', 'Hazard Zones'],
            ['routes', 'Planned Routes'],
            ['vehicles', 'Simulated Vehicles']
          ].map(([key, label]) => `
            <label class="row-check"><input type="checkbox" class="map-layer-chk" data-layer="${key}" ${state.visibleLayers[key] ? 'checked' : ''} /> ${label}</label>
          `).join('')}
        </div>
      </fieldset>

      <div class="grid-map-split">
        <div>
          <div id="tactical-map" role="region" aria-label="Leaflet OpenStreetMap logistics map"></div>
          <div id="map-offline-fallback" class="warn-box mt-sm is-hidden">
            OpenStreetMap tiles unavailable offline; coordinates and Accessible Location Directory remain active.
          </div>
          <div class="map-legend">
            <span class="legend-item"><span class="dot map-dot-laterite"></span> Relief Centres</span>
            <span class="legend-item"><span class="dot map-dot-palm"></span> Supply Points</span>
            <span class="legend-item"><span class="dot map-dot-turmeric"></span> Request Areas &amp; En-Route Vehicles</span>
            <span class="legend-item"><span class="dot map-dot-muted"></span> Volunteer Areas</span>
            <span class="legend-item"><span class="dot map-dot-alert"></span> Hazard Zones</span>
            <span class="legend-item"><span class="dot map-dot-river"></span> Planned Routes</span>
          </div>
        </div>

        <div class="card-sub">
          <div class="card-header mb-xs pb-xs">
            <h3 class="card-title">Accessible Location Directory</h3>
            <span class="badge badge-neutral">${directoryRows.length} entries</span>
          </div>
          <div class="table-wrap scroll-box">
            <table>
              <caption class="sr-only">Accessible list alternative for all map layers</caption>
              <thead>
                <tr>
                  <th scope="col">Layer</th>
                  <th scope="col">Name</th>
                  <th scope="col">Details</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                ${directoryRows.length ? directoryRows.map((r) => `
                  <tr>
                    <td><span class="badge badge-neutral">${escapeHtml(r.layer)}</span></td>
                    <td><strong>${escapeHtml(r.name)}</strong></td>
                    <td>${escapeHtml(r.details)}</td>
                    <td><button type="button" class="btn btn-secondary btn-sm dir-focus-btn" data-lat="${r.lat}" data-lng="${r.lng}">Focus</button></td>
                  </tr>
                `).join('') : '<tr><td colspan="4" class="card-subtitle">No entries match the selected layer and distance filter.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Create Circular Hazard Zone</h3>
        <span class="badge badge-alert">Coordinator / Admin Only</span>
      </div>
      <form id="map-hazard-form">
        <div class="grid-3">
          <div class="form-row">
            <label for="haz-form-name">Hazard Name</label>
            <input id="haz-form-name" class="input" type="text" required maxlength="60" placeholder="e.g., Saidapet Causeway Flood" />
          </div>
          <div class="form-row">
            <label for="haz-form-cat">Category</label>
            <select id="haz-form-cat" class="select">
              <option value="Flooded Road">Flooded Road</option>
              <option value="Blocked Bridge">Blocked Bridge</option>
              <option value="Downed Power Line">Downed Power Line</option>
              <option value="Debris / Obstruction">Debris / Obstruction</option>
            </select>
          </div>
          <div class="form-row">
            <label for="haz-form-desc">Description</label>
            <input id="haz-form-desc" class="input" type="text" maxlength="100" placeholder="Public corridor details" />
          </div>
        </div>
        <div class="grid-3">
          <div class="form-row">
            <label for="haz-form-lat">Latitude</label>
            <input id="haz-form-lat" class="input" type="number" step="0.0001" value="${pendingLat}" required />
          </div>
          <div class="form-row">
            <label for="haz-form-lng">Longitude</label>
            <input id="haz-form-lng" class="input" type="number" step="0.0001" value="${pendingLng}" required />
          </div>
          <div class="form-row">
            <label for="haz-form-radius">Radius (km)</label>
            <input id="haz-form-radius" class="input" type="number" step="0.1" min="0.2" max="15" value="0.8" required />
          </div>
        </div>
        <button type="submit" class="btn btn-danger" ${canHazard ? '' : 'disabled'}>Add Hazard Zone</button>
      </form>
    </div>
  `;

  mapService.init('tactical-map', handlers.onMapClick, state.mapCenter);
  mapService.renderAll(state);
  mapService.invalidate();

  container.querySelector('#map-search-btn').addEventListener('click', () => {
    handlers.onAreaSearch(container.querySelector('#map-search-input').value);
  });
  container.querySelector('#map-cat-filter').addEventListener('change', (e) => handlers.onFilterCategory(e.target.value));
  container.querySelector('#map-radius-filter').addEventListener('change', (e) => handlers.onFilterRadius(e.target.value));
  container.querySelector('#map-geolocate-btn').addEventListener('click', handlers.onGeolocate);
  container.querySelector('#map-place-hazard-btn').addEventListener('click', handlers.onTogglePlaceHazard);
  container.querySelector('#map-manual-area-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handlers.onSetManualCenter({
      label: container.querySelector('#map-manual-label').value,
      lat: Number(container.querySelector('#map-manual-lat').value),
      lng: Number(container.querySelector('#map-manual-lng').value)
    });
  });
  container.querySelectorAll('.map-layer-chk').forEach((chk) => {
    chk.addEventListener('change', () => handlers.onToggleLayer(chk.dataset.layer, chk.checked));
  });
  container.querySelectorAll('.dir-focus-btn').forEach((btn) => {
    btn.addEventListener('click', () => mapService.focus(Number(btn.dataset.lat), Number(btn.dataset.lng)));
  });
  container.querySelector('#map-hazard-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handlers.onSubmitHazardForm({
      name: container.querySelector('#haz-form-name').value,
      category: container.querySelector('#haz-form-cat').value,
      description: container.querySelector('#haz-form-desc').value,
      lat: Number(container.querySelector('#haz-form-lat').value),
      lng: Number(container.querySelector('#haz-form-lng').value),
      radiusKm: Number(container.querySelector('#haz-form-radius').value)
    });
  });
}

function buildDirectoryRows(state, mapService) {
  const f = state.mapCategoryFilter;
  const anchor = state.mapCenter || { lat: 12.995, lng: 80.220 };
  const maxKm = state.mapRadiusFilterKm === 'ALL' ? Infinity : Number(state.mapRadiusFilterKm);
  const rows = [];

  const pushIfInside = (layer, name, details, lat, lng) => {
    const dist = haversineKm(anchor.lat, anchor.lng, lat, lng);
    if (dist <= maxKm) {
      rows.push({ layer, name, details: `${details} (${dist.toFixed(1)} km)`, lat, lng });
    }
  };

  if (f === 'ALL' || f === 'centres') {
    state.reliefCentres.forEach((c) => {
      const cap = c.verified ? `${c.occupancy}/${c.capacity}` : 'Unverified capacity';
      pushIfInside('Relief Centre', c.name, `${c.area} · ${c.status} (${cap})`, c.lat, c.lng);
    });
  }
  if (f === 'ALL' || f === 'depots') {
    const seen = new Set();
    state.supplies.forEach((s) => {
      if (seen.has(s.supplierId)) return;
      seen.add(s.supplierId);
      const avail = state.supplies.filter((x) => x.supplierId === s.supplierId).reduce((a, x) => a + getAvailableStock(x), 0);
      pushIfInside('Supply Point', s.supplierName, `${s.supplierArea} · Avail: ${avail}`, s.lat, s.lng);
    });
  }
  if (f === 'ALL' || f === 'requests') {
    state.requests.forEach((r) => pushIfInside('Request Area', r.area, `${r.qty} x ${r.itemName} (${r.priority})`, r.lat, r.lng));
  }
  if (f === 'ALL' || f === 'volunteers') {
    (state.volunteers || []).forEach((v) => {
      pushIfInside('Volunteer Area', v.codename, `${v.serviceArea} · ${v.supportCategory} (${v.availability})`, v.lat, v.lng);
    });
  }
  if (f === 'ALL' || f === 'hazards') {
    state.hazards.forEach((h) => pushIfInside('Hazard Zone', h.name, `${h.category}, r=${h.radiusKm} km`, h.lat, h.lng));
  }
  if (f === 'ALL' || f === 'routes') {
    const top = state.lastOrchestration?.topRecommendation;
    if (top?.route?.waypoints?.length) {
      pushIfInside(
        'Planned Route',
        `${top.supplierName} -> ${state.lastOrchestration.request.area}`,
        `${top.route.distanceKm} km (~${top.route.etaMin}m) Prototype`,
        top.route.waypoints[0].lat,
        top.route.waypoints[0].lng
      );
    }
  }
  if (f === 'ALL' || f === 'vehicles') {
    const activeByVeh = new Map();
    state.deliveryOrders
      .filter((o) => o.status === 'IN TRANSIT' || o.status === 'VOLUNTEER ACCEPTS')
      .forEach((o) => activeByVeh.set(o.vehicleId, o));
    state.vehicles.forEach((v) => {
      const ord = activeByVeh.get(v.id);
      const pos = ord ? mapService.interpolateWaypoints(ord.waypoints, ord.vehicleProgress || 0) : [v.lat, v.lng];
      const desc = ord ? `${ord.id} ${ord.status} (${Math.round((ord.vehicleProgress || 0) * 100)}%)` : `${v.status} · ${v.capacityUnits}u cap`;
      pushIfInside('Vehicle (DEMO)', v.label, desc, pos[0], pos[1]);
    });
  }
  return rows;
}
