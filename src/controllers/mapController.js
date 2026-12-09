import { appState, notify } from '../store/appStore.js';
import { sanitizeText, isValidLatLng, containsPrivateContactInfo } from '../utils/validation.js';
import { saveHazardToFirestoreOptional } from '../services/firebaseService.js';
import { requirePermission } from './consoleController.js';

/**
 * Builds event handlers for the Leaflet Tactical Map and Accessible Location Directory.
 * @param {import('../services/mapService.js').TacticalMapService} mapService
 * @param {Function} showToast
 */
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
        async (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(3));
          const lng = Number(pos.coords.longitude.toFixed(3));
          let areaLabel = 'Device Approximate Area';
          try {
            const rev = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, {
              referrerPolicy: 'no-referrer'
            });
            if (rev.ok) {
              const info = await rev.json();
              const town = info?.address?.suburb || info?.address?.city || info?.address?.town;
              if (town) areaLabel = sanitizeText(town);
            }
          } catch {
            // Keep generic areaLabel offline
          }
          appState.mapCenter = { lat, lng, label: areaLabel };
          mapService.focus(lat, lng, 13);
          showToast(`Centered on approximate area: ${areaLabel} (~${lat}, ${lng}).`, 'success');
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
      const cleanDesc = sanitizeText(description);
      if (!cleanName || !isValidLatLng(lat, lng)) {
        showToast('Please provide a valid hazard name and coordinates.', 'error');
        return;
      }
      if (containsPrivateContactInfo(cleanName) || containsPrivateContactInfo(cleanDesc)) {
        showToast('Privacy guard: phone numbers and emails are blocked in hazard descriptions.', 'error');
        return;
      }
      const hazard = {
        id: `HAZ-${appState.hazards.length + 1}`,
        name: cleanName,
        category: sanitizeText(category),
        description: cleanDesc,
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
