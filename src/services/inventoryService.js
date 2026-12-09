/**
 * Safe inventory & stock allocation operations.
 * Guarantees zero negative stock and prevents duplicate allocation for the same allocationId.
 */

export function getAvailableStock(supply) {
  if (!supply) return 0;
  return Math.max(0, Number(supply.totalStock || 0) - Number(supply.reservedStock || 0));
}

export function getStockStatus(supply) {
  const avail = getAvailableStock(supply);
  if (avail <= 0) return 'Out of Stock';
  if (avail <= 20) return 'Low Stock';
  return 'In Stock';
}

/**
 * Atomically reserve stock for an allocationId.
 * Prevents negative stock and rejects duplicate allocationId reservations.
 */
export function reserveStock(supply, qty, allocationId, allocationRegistry = new Set()) {
  if (!supply) return { ok: false, reason: 'Supply record not found.' };
  const amount = Number(qty);
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
    return { ok: false, reason: 'Reservation quantity must be a positive integer.' };
  }
  if (!allocationId) {
    return { ok: false, reason: 'allocationId is required to prevent double allocation.' };
  }
  if (allocationRegistry.has(allocationId)) {
    return { ok: false, reason: `Duplicate allocation blocked (${allocationId} already reserved).` };
  }
  const available = getAvailableStock(supply);
  if (amount > available) {
    return { ok: false, reason: `Insufficient unreserved stock (${available} available, ${amount} requested).` };
  }

  supply.reservedStock = Number(supply.reservedStock || 0) + amount;
  supply.updatedAt = new Date().toLocaleTimeString();
  allocationRegistry.add(allocationId);

  return {
    ok: true,
    allocationId,
    reservedQty: amount,
    remainingAvailable: getAvailableStock(supply)
  };
}

/**
 * Release previously reserved stock (e.g., on Coordinator rejection or Volunteer decline).
 */
export function releaseStock(supply, qty, allocationId, allocationRegistry = new Set()) {
  if (!supply) return { ok: false, reason: 'Supply record not found.' };
  const amount = Number(qty);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: 'Release quantity must be positive.' };
  }
  if (supply.reservedStock < amount) {
    return { ok: false, reason: 'Cannot release more than currently reserved stock.' };
  }
  supply.reservedStock = Math.max(0, supply.reservedStock - amount);
  supply.updatedAt = new Date().toLocaleTimeString();
  if (allocationId) allocationRegistry.delete(allocationId);
  return { ok: true, remainingAvailable: getAvailableStock(supply) };
}

/**
 * Finalize delivery: deducts from both totalStock and reservedStock atomically.
 */
export function commitDelivery(supply, qty, allocationId, allocationRegistry = new Set()) {
  if (!supply) return { ok: false, reason: 'Supply record not found.' };
  const amount = Number(qty);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: 'Commit quantity must be positive.' };
  }
  if (supply.reservedStock < amount || supply.totalStock < amount) {
    return { ok: false, reason: 'Invariant violation: insufficient reserved or total stock to commit.' };
  }
  supply.reservedStock = Math.max(0, supply.reservedStock - amount);
  supply.totalStock = Math.max(0, supply.totalStock - amount);
  supply.updatedAt = new Date().toLocaleTimeString();
  if (allocationId) allocationRegistry.delete(allocationId);
  return { ok: true, totalStock: supply.totalStock, remainingAvailable: getAvailableStock(supply) };
}

export function restockSupply(supply, addQty) {
  const amount = Number(addQty);
  if (!supply || !Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
    return { ok: false, reason: 'Restock quantity must be a positive integer.' };
  }
  supply.totalStock = Number(supply.totalStock || 0) + amount;
  supply.updatedAt = new Date().toLocaleTimeString();
  return { ok: true, totalStock: supply.totalStock, available: getAvailableStock(supply) };
}
