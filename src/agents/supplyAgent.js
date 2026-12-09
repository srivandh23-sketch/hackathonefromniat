import {
  getAvailableStock,
  reserveStock,
  releaseStock,
  commitDelivery
} from '../services/inventoryService.js';

/**
 * AGENT 2: Supply Finder Agent
 * Matches relief requests against supplier inventory, identifies shortages,
 * computes remaining stock, and provides atomic reservation/release/commit helpers.
 */
export const SupplyFinderAgent = {
  name: 'Supply Finder Agent',
  getAvailableStock,
  reserveStock,
  releaseStock,
  commitDelivery,

  run(request, supplies) {
    const matchingSupplies = supplies.filter(
      (s) => s.itemKey === request.itemKey || (!request.itemKey && s.category === request.category)
    );

    let totalRegionalAvailable = 0;
    const evaluations = matchingSupplies.map((supply) => {
      const availableStock = getAvailableStock(supply);
      totalRegionalAvailable += availableStock;
      const allocatableQty = Math.min(availableStock, request.qty);
      const remainingAfterAllocation = Math.max(0, availableStock - allocatableQty);
      const sufficiencyRatio = request.qty > 0 ? allocatableQty / request.qty : 1;
      const shortageAtSupplier = Math.max(0, request.qty - availableStock);

      return {
        supplyId: supply.id,
        supplierId: supply.supplierId,
        supplierName: supply.supplierName,
        supplierArea: supply.supplierArea,
        lat: supply.lat,
        lng: supply.lng,
        itemKey: supply.itemKey,
        itemName: supply.itemName,
        availableStock,
        requestedQty: request.qty,
        allocatableQty,
        remainingAfterAllocation,
        sufficiencyRatio,
        shortageAtSupplier
      };
    });

    const regionalShortage = Math.max(0, request.qty - totalRegionalAvailable);
    const hasRegionalShortage = totalRegionalAvailable < request.qty;

    return {
      agent: this.name,
      evaluations,
      totalRegionalAvailable,
      regionalShortage,
      hasRegionalShortage,
      summary: hasRegionalShortage
        ? `Regional shortage detected: requested ${request.qty}, regional available ${totalRegionalAvailable} (short by ${regionalShortage}).`
        : `Sufficient regional stock: ${totalRegionalAvailable} units available across ${evaluations.length} supplier(s).`
    };
  }
};
