import { canCorrectShipment } from '../../shared/shipment-recovery.mjs';

import { isReturnInTransit } from '../../shared/return-replacement.mjs';

const staleAfterMs = 48 * 60 * 60 * 1000;
const openShipment = new Set(['confirmed', 'processing', 'on_way']);

export function buildActionQueue(orders, now = Date.now(), replacements = new Map()) {
  const entries = [];
  const replaced = new Set(orders.map((order) => order.replacementOfId).filter(Boolean));
  for (const order of orders) {
    if (order.deletedAt || order.status === 'delivered') continue;
    const parsed = Date.parse(order.updatedAt);
    const updated = Number.isFinite(parsed) ? parsed : null;
    let kind;
    if (!order.carrierDeletedAt && isReturnInTransit(order.darbStatus)) {
      kind = 'returning';
    } else if (order.status === 'cancelled' && !order.carrierDeletedAt && replacements.get(order.id)?.length && !replaced.has(order.id)) {
      kind = 'replacement';
    } else if (['returned', 'cancelled'].includes(order.status) && !replaced.has(order.id)) {
      kind = 'replacementReview';
    } else if (order.status === 'attention') {
      kind = order.readyToRetry && !order.shippingError && !order.carrierDeletedAt && canCorrectShipment(order) ? 'ready' : 'review';
    } else if (!order.carrierDeletedAt && order.status === 'delivery_failed') {
      kind = 'failed';
    } else if (!order.carrierDeletedAt && order.status === 'postponed') {
      kind = 'postponed';
    } else if (!order.carrierDeletedAt && order.shipmentReference && openShipment.has(order.status) &&
      updated !== null && now - updated >= staleAfterMs) {
      kind = 'stale';
    }
    if (kind) entries.push({ order, kind, updated });
  }
  const priority = { review: 0, failed: 1, ready: 2, replacement: 3, replacementReview: 4, returning: 5, postponed: 6, stale: 7 };
  return entries.sort((a, b) => priority[a.kind] - priority[b.kind] ||
    (a.updated ?? Infinity) - (b.updated ?? Infinity) || a.order.id.localeCompare(b.order.id));
}
