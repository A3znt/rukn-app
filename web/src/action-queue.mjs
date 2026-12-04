import { canCorrectShipment } from '../../shared/shipment-recovery.mjs';

const staleAfterMs = 48 * 60 * 60 * 1000;
const openShipment = new Set(['confirmed', 'processing', 'on_way']);

export function buildActionQueue(orders, now = Date.now()) {
  const entries = [];
  for (const order of orders) {
    if (order.deletedAt || ['delivered', 'returned', 'cancelled'].includes(order.status)) continue;
    const parsed = Date.parse(order.updatedAt);
    const updated = Number.isFinite(parsed) ? parsed : null;
    let kind;
    if (order.status === 'attention') {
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
  const priority = { review: 0, failed: 1, ready: 2, postponed: 3, stale: 4 };
  return entries.sort((a, b) => priority[a.kind] - priority[b.kind] ||
    (a.updated ?? Infinity) - (b.updated ?? Infinity) || a.order.id.localeCompare(b.order.id));
}
