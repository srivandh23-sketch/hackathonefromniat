import { hasPermission } from '../utils/permissions.js';
import { commitDelivery, releaseStock } from './inventoryService.js';

/**
 * Valid human-in-the-loop order statuses & strict transition rules.
 */
export const ORDER_STATUS = {
  PROPOSED: 'PROPOSED MATCH',
  CONFIRMED: 'COORDINATOR CONFIRMS',
  REJECTED: 'COORDINATOR REJECTED',
  ACCEPTED: 'VOLUNTEER ACCEPTS',
  DECLINED: 'VOLUNTEER DECLINES',
  IN_TRANSIT: 'IN TRANSIT',
  DELIVERED: 'DELIVERED'
};

export const VALID_TRANSITIONS = {
  [ORDER_STATUS.PROPOSED]: {
    confirm: { next: ORDER_STATUS.CONFIRMED, permission: 'confirmOrder' },
    reject: { next: ORDER_STATUS.REJECTED, permission: 'rejectOrder', releaseStock: true }
  },
  [ORDER_STATUS.CONFIRMED]: {
    accept: { next: ORDER_STATUS.ACCEPTED, permission: 'acceptDeclineOrder' },
    decline: { next: ORDER_STATUS.DECLINED, permission: 'acceptDeclineOrder', releaseStock: true }
  },
  [ORDER_STATUS.ACCEPTED]: {
    startTransit: { next: ORDER_STATUS.IN_TRANSIT, permission: 'updateDeliveryTransit' }
  },
  [ORDER_STATUS.IN_TRANSIT]: {
    markDelivered: { next: ORDER_STATUS.DELIVERED, permission: 'updateDeliveryTransit', commitStock: true }
  }
};

export function transitionDeliveryOrder(order, action, role, supplies, allocationRegistry, vehicles = []) {
  if (!order) return { ok: false, reason: 'Order not found.' };
  const stateMap = VALID_TRANSITIONS[order.status];
  if (!stateMap || !stateMap[action]) {
    return { ok: false, reason: `Invalid transition "${action}" from status "${order.status}".` };
  }
  const spec = stateMap[action];
  if (!hasPermission(role, spec.permission)) {
    return { ok: false, reason: `Role "${role}" is not permitted to perform "${action}".` };
  }

  const supply = supplies.find((s) => s.id === order.supplyId);
  if (spec.releaseStock && supply) {
    releaseStock(supply, order.qty, order.allocationId, allocationRegistry);
  }
  if (spec.commitStock && supply) {
    const commitRes = commitDelivery(supply, order.qty, order.allocationId, allocationRegistry);
    if (!commitRes.ok) return commitRes;
  }

  order.status = spec.next;
  const vehicle = vehicles.find((v) => v.id === order.vehicleId);

  if (spec.next === ORDER_STATUS.IN_TRANSIT) {
    order.vehicleProgress = 0.05;
    if (vehicle) vehicle.status = 'En Route';
  } else if (spec.next === ORDER_STATUS.DELIVERED) {
    order.vehicleProgress = 1;
    if (vehicle) vehicle.status = 'Delivered';
  } else if (spec.releaseStock && vehicle) {
    vehicle.status = 'Idle';
  }

  order.history.push(`${new Date().toLocaleTimeString()} — ${spec.next} (by ${role})`);
  return { ok: true, order };
}
