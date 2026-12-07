import { canCorrectShipment } from '../../shared/shipment-recovery.mjs';

const staleAfterMs = 48 * 60 * 60 * 1000;
const openShipment = new Set(['confirmed', 'processing', 'on_way']);

export function buildActionQueue(orders, now = Date.now(), replacements = new Map()) {
  const entries = [];
  for (const order of orders) {
    if (order.deletedAt || ['delivered', 'returned'].includes(order.status)) continue;
    const parsed = Date.parse(order.updatedAt);
    const updated = Number.isFinite(parsed) ? parsed : null;
    let kind;
    if (order.status === 'cancelled' && !order.carrierDeletedAt && replacements.get(order.id)?.length) {
      kind = 'replacement';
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
  const priority = { review: 0, failed: 1, ready: 2, replacement: 3, postponed: 4, stale: 5 };
  return entries.sort((a, b) => priority[a.kind] - priority[b.kind] ||
    (a.updated ?? Infinity) - (b.updated ?? Infinity) || a.order.id.localeCompare(b.order.id));
}
