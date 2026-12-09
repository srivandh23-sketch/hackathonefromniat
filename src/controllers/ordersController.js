import { appState, notify } from '../store/appStore.js';
import { sanitizeText, containsPrivateContactInfo } from '../utils/validation.js';
import { ORDER_STATUS, transitionDeliveryOrder } from '../services/orderService.js';
import { syncDocToFirestoreOptional } from '../services/firebaseService.js';
import { requirePermission } from './consoleController.js';

/**
 * Builds event handlers for Delivery Orders, Fleet Tracker, and Volunteer Connect.
 * @param {Function} showToast
 */
export function buildOrdersHandlers(showToast) {
  return {
    onToggleGpsOptIn: () => {
      if (!requirePermission('volunteerGpsOptIn', 'Volunteer GPS Opt-In', showToast)) return;
      appState.gpsOptIn = !appState.gpsOptIn;
      showToast(`Volunteer GPS Opt-In turned ${appState.gpsOptIn ? 'ON (active transit only)' : 'OFF'}.`);
      notify(false);
    },
    onOrderAction: (orderId, action) => {
      const order = appState.deliveryOrders.find((o) => o.id === orderId);
      const res = transitionDeliveryOrder(
        order,
        action,
        appState.role,
        appState.supplies,
        appState.allocationRegistry,
        appState.vehicles
      );
      if (!res.ok) {
        showToast(res.reason, 'error');
        return;
      }
      const hasActiveTransit = appState.deliveryOrders.some((o) => o.status === ORDER_STATUS.IN_TRANSIT);
      if (!hasActiveTransit && appState.gpsOptIn) {
        appState.gpsOptIn = false;
      }
      showToast(`Order ${order.id} updated to ${order.status}.`, 'success');
      syncDocToFirestoreOptional(appState.firebaseStatus, 'deliveryOrders', order.id, order);
      notify();
    },
    onToggleVolunteerAvailability: (volId) => {
      if (!requirePermission('updateVolunteerProfile', 'Update Volunteer Availability', showToast)) return;
      const vol = appState.volunteers.find((v) => v.id === volId);
      if (!vol) return;
      const cycle = ['Available', 'Standby', 'Off Duty'];
      vol.availability = cycle[(cycle.indexOf(vol.availability) + 1) % cycle.length];
      showToast(`${vol.codename} status updated to ${vol.availability}.`, 'success');
      notify();
    },
    onVerifyVolunteer: (volId) => {
      if (!requirePermission('verifyCommunityReport', 'Verify Volunteer', showToast)) return;
      const vol = appState.volunteers.find((v) => v.id === volId);
      if (!vol) return;
      vol.verified = true;
      showToast(`${vol.codename} marked verified.`, 'success');
      notify();
    },
    onAddVolunteer: ({ codename, serviceArea, supportCategory }) => {
      if (!requirePermission('updateVolunteerProfile', 'Register Volunteer Profile', showToast)) return;
      const cleanName = sanitizeText(codename);
      const cleanArea = sanitizeText(serviceArea);
      if (!cleanName || !cleanArea) {
        showToast('Please enter display codename and approximate service area.', 'error');
        return;
      }
      if (containsPrivateContactInfo(cleanName) || containsPrivateContactInfo(cleanArea)) {
        showToast('Privacy guard: do not enter phone numbers or email addresses in public volunteer fields.', 'error');
        return;
      }
      const newVol = {
        id: `VOL-${10 + appState.volunteers.length}`,
        codename: `${cleanName} (DEMO)`,
        serviceArea: cleanArea,
        supportCategory: sanitizeText(supportCategory),
        verified: false,
        availability: 'Available',
        lat: 12.995,
        lng: 80.220,
        serviceRadiusKm: 2.0
      };
      appState.volunteers.unshift(newVol);
      syncDocToFirestoreOptional(appState.firebaseStatus, 'volunteers', newVol.id, newVol);
      showToast(`Volunteer profile "${cleanName}" saved without private contact fields.`, 'success');
      notify();
    }
  };
}
