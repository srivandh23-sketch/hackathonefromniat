import { escapeHtml } from '../utils/validation.js';
import { getAvailableStock } from './inventoryService.js';
import { haversineKm } from '../utils/distance.js';

/**
 * Leaflet + OpenStreetMap tactical map service for RLS WORKERS.
 * Layer colours strictly match tokens.css palette.
 */
export class TacticalMapService {
  constructor() {
    this.map = null;
    this.layers = {};
    this.vehicleMarkers = new Map();
    this.tileErrorShown = false;
  }

  /** Returns global Leaflet namespace when running in a browser context. */
  getL() {
    return typeof window !== 'undefined' ? window.L : null;
  }

  /**
   * Initializes (or safely re-attaches after DOM re-render) the Leaflet map instance.
   */
  init(containerId, onMapClick, center = { lat: 12.995, lng: 80.220 }, zoom = 12) {
    const L = this.getL();
    if (!L) return false;
    const el = document.getElementById(containerId);
    if (!el) return false;

    if (this.map) {
      if (this.map.getContainer() === el) return true;
      const prevCenter = this.map.getCenter();
      const prevZoom = this.map.getZoom();
      this.map.remove();
      this.map = null;
      this.layers = {};
      if (prevCenter) {
        center = { lat: prevCenter.lat, lng: prevCenter.lng };
        zoom = prevZoom || zoom;
      }
    }

    this.map = L.map(containerId, { zoomControl: true }).setView([center.lat, center.lng], zoom);
    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });
    tileLayer.on('tileerror', () => {
      if (!this.tileErrorShown) {
        this.tileErrorShown = true;
        const mapEl = document.getElementById(containerId);
        if (mapEl) mapEl.classList.add('map-offline-grid');
        const warn = document.getElementById('map-offline-fallback');
        if (warn) warn.classList.remove('is-hidden');
      }
    });
    tileLayer.addTo(this.map);

    ['centres', 'depots', 'requests', 'volunteers', 'hazards', 'routes', 'vehicles'].forEach((name) => {
      this.layers[name] = L.layerGroup().addTo(this.map);
    });

    if (onMapClick) {
      this.map.on('click', (e) => onMapClick(e.latlng));
    }
    return true;
  }

  /** Refreshes Leaflet container dimensions after tab switches. */
  invalidate() {
    if (this.map) {
      setTimeout(() => this.map.invalidateSize(), 120);
    }
  }

  /** Centers and zooms the map on target coordinates. */
  focus(lat, lng, zoom = 14) {
    if (this.map) {
      this.map.setView([lat, lng], zoom);
    }
  }

  /** Checks whether a coordinate falls inside the active distance filter radius. */
  withinRadius(state, lat, lng) {
    if (state.mapRadiusFilterKm === 'ALL') return true;
    const maxKm = Number(state.mapRadiusFilterKm);
    if (!Number.isFinite(maxKm)) return true;
    const anchor = state.mapCenter || { lat: 12.995, lng: 80.220 };
    return haversineKm(anchor.lat, anchor.lng, lat, lng) <= maxKm;
  }

  /** Computes interpolated [lat, lng] along a waypoint array for progress in [0, 1]. */
  interpolateWaypoints(waypoints, progress) {
    if (!waypoints || !waypoints.length) return [13.0, 80.22];
    if (waypoints.length === 1 || progress <= 0) return [waypoints[0].lat, waypoints[0].lng];
    if (progress >= 1) {
      const last = waypoints[waypoints.length - 1];
      return [last.lat, last.lng];
    }
    const segs = waypoints.length - 1;
    const scaled = progress * segs;
    const idx = Math.min(segs - 1, Math.floor(scaled));
    const t = scaled - idx;
    const a = waypoints[idx];
    const b = waypoints[idx + 1];
    return [a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t];
  }

  /** Clears and draws all 7 map layers according to layer toggles, category, and radius filters. */
  renderAll(state) {
    const L = this.getL();
    if (!L || !this.map) return;

    Object.keys(this.layers).forEach((k) => {
      const grp = this.layers[k];
      grp.clearLayers();
      const catAllow = state.mapCategoryFilter === 'ALL' || state.mapCategoryFilter === k;
      if (state.visibleLayers[k] && catAllow) {
        if (!this.map.hasLayer(grp)) this.map.addLayer(grp);
      } else if (this.map.hasLayer(grp)) {
        this.map.removeLayer(grp);
      }
    });

    this.renderCentresLayer(L, state);
    this.renderDepotsLayer(L, state);
    this.renderRequestsLayer(L, state);
    this.renderVolunteersLayer(L, state);
    this.renderHazardsLayer(L, state);
    this.renderRoutesLayer(L, state);
    this.renderVehiclesLayer(L, state);
  }

  renderCentresLayer(L, state) {
    if (!state.visibleLayers.centres) return;
    state.reliefCentres
      .filter((c) => this.withinRadius(state, c.lat, c.lng))
      .forEach((c) => {
        const capText = c.verified ? `${c.occupancy} / ${c.capacity}` : 'Hidden until verified';
        L.circleMarker([c.lat, c.lng], {
          radius: 8, color: '#FFFDF8', weight: 2, fillColor: '#B5472B', fillOpacity: 0.95
        })
          .bindPopup(`<strong>${escapeHtml(c.name)}</strong><br/>Status: ${escapeHtml(c.status)} (${c.verified ? 'Verified' : 'Unverified'})<br/>Capacity: ${escapeHtml(capText)}`)
          .addTo(this.layers.centres);
      });
  }

  renderDepotsLayer(L, state) {
    if (!state.visibleLayers.depots) return;
    const seen = new Set();
    state.supplies.forEach((s) => {
      if (seen.has(s.supplierId) || !this.withinRadius(state, s.lat, s.lng)) return;
      seen.add(s.supplierId);
      const totalAvail = state.supplies
        .filter((x) => x.supplierId === s.supplierId)
        .reduce((acc, x) => acc + getAvailableStock(x), 0);
      L.circleMarker([s.lat, s.lng], {
        radius: 9, color: '#FFFDF8', weight: 2, fillColor: '#2E5E4E', fillOpacity: 0.95
      })
        .bindPopup(`<strong>${escapeHtml(s.supplierName)}</strong><br/>Total Available Units: ${totalAvail}`)
        .addTo(this.layers.depots);
    });
  }

  renderRequestsLayer(L, state) {
    if (!state.visibleLayers.requests) return;
    state.requests
      .filter((r) => this.withinRadius(state, r.lat, r.lng))
      .forEach((r) => {
        L.circle([r.lat, r.lng], {
          radius: (r.approxRadiusKm || 0.7) * 1000,
          color: '#1C2226', weight: 1.5, dashArray: '5,5', fillColor: '#E3A72F', fillOpacity: 0.25
        })
          .bindPopup(`<strong>${escapeHtml(r.area)}</strong> (${escapeHtml(r.id)})<br/>Landmark: ${escapeHtml(r.landmark)}<br/>Needs: ${r.qty} x ${escapeHtml(r.itemName)}<br/><em>Approximate public zone only</em>`)
          .addTo(this.layers.requests);
      });
  }

  renderVolunteersLayer(L, state) {
    if (!state.visibleLayers.volunteers) return;
    (state.volunteers || [])
      .filter((v) => this.withinRadius(state, v.lat, v.lng))
      .forEach((v) => {
        L.circle([v.lat, v.lng], {
          radius: (v.serviceRadiusKm || 2) * 1000,
          color: '#5B6770', weight: 1.5, dashArray: '3,5', fillColor: '#5B6770', fillOpacity: 0.12
        })
          .bindPopup(`<strong>${escapeHtml(v.codename)}</strong><br/>Service Area: ${escapeHtml(v.serviceArea)}<br/>Support: ${escapeHtml(v.supportCategory)} (${escapeHtml(v.availability)})`)
          .addTo(this.layers.volunteers);
      });
  }

  renderHazardsLayer(L, state) {
    if (!state.visibleLayers.hazards) return;
    state.hazards
      .filter((h) => this.withinRadius(state, h.lat, h.lng))
      .forEach((h) => {
        L.circle([h.lat, h.lng], {
          radius: h.radiusKm * 1000,
          color: '#8E1B1B', weight: 2.5, fillColor: '#8E1B1B', fillOpacity: 0.24
        })
          .bindPopup(`<strong>Hazard: ${escapeHtml(h.name)}</strong><br/>Category: ${escapeHtml(h.category)}<br/>Radius: ${h.radiusKm} km`)
          .addTo(this.layers.hazards);
      });
  }

  renderRoutesLayer(L, state) {
    if (!state.visibleLayers.routes) return;
    const top = state.lastOrchestration?.topRecommendation;
    if (top?.route?.waypoints?.length) {
      L.polyline(top.route.waypoints.map((w) => [w.lat, w.lng]), {
        color: '#2F5F7A', weight: 4.5, opacity: 0.92
      })
        .bindPopup(`<strong>Recommended Prototype Route</strong><br/>${escapeHtml(top.supplierName)} -> ${escapeHtml(state.lastOrchestration.request.area)}<br/>${top.route.distanceKm} km (~${top.route.etaMin} min)<br/><em>Prototype – verify with local authorities</em>`)
        .addTo(this.layers.routes);
    }
    state.deliveryOrders.forEach((o) => {
      if (o.waypoints?.length && o.status !== 'DELIVERED' && o.status !== 'VOLUNTEER DECLINES' && o.status !== 'COORDINATOR REJECTED') {
        L.polyline(o.waypoints.map((w) => [w.lat, w.lng]), {
          color: '#2F5F7A', weight: 3, dashArray: '6,4', opacity: 0.85
        })
          .bindPopup(`<strong>Order ${escapeHtml(o.id)}</strong> (${escapeHtml(o.status)})<br/><em>Prototype – verify with local authorities</em>`)
          .addTo(this.layers.routes);
      }
    });
  }

  renderVehiclesLayer(L, state) {
    this.vehicleMarkers.clear();
    if (!state.visibleLayers.vehicles) return;

    const activeByVehicle = new Map();
    state.deliveryOrders.forEach((o) => {
      if (o.status === 'IN TRANSIT' || o.status === 'VOLUNTEER ACCEPTS') {
        activeByVehicle.set(o.vehicleId, o);
      }
    });

    (state.vehicles || []).forEach((v) => {
      const activeOrder = activeByVehicle.get(v.id);
      const pos = activeOrder
        ? this.interpolateWaypoints(activeOrder.waypoints, activeOrder.vehicleProgress || 0)
        : [v.lat, v.lng];
      if (!this.withinRadius(state, pos[0], pos[1])) return;

      const isEnRoute = Boolean(activeOrder);
      const marker = L.circleMarker(pos, {
        radius: isEnRoute ? 8 : 6,
        color: '#1C2226',
        weight: 2,
        fillColor: isEnRoute ? '#E3A72F' : '#F5F0E6',
        fillOpacity: 1
      })
        .bindPopup(
          isEnRoute
            ? `<strong>Vehicle (DEMO): ${escapeHtml(v.label)}</strong><br/>Order: ${escapeHtml(activeOrder.id)} (${escapeHtml(activeOrder.status)})<br/>Progress: ${Math.round((activeOrder.vehicleProgress || 0) * 100)}%`
            : `<strong>Vehicle (DEMO): ${escapeHtml(v.label)}</strong><br/>Status: ${escapeHtml(v.status)} · Cap: ${v.capacityUnits}u`
        )
        .addTo(this.layers.vehicles);

      if (activeOrder) {
        this.vehicleMarkers.set(activeOrder.id, marker);
      }
    });
  }

  /** Updates live marker coordinates for an in-transit order without redrawing all layers. */
  updateVehiclePosition(order) {
    const marker = this.vehicleMarkers.get(order.id);
    if (marker && order.waypoints) {
      marker.setLatLng(this.interpolateWaypoints(order.waypoints, order.vehicleProgress || 0));
    }
  }
}
