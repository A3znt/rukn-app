import { canCorrectShipment } from '../../shared/shipment-recovery.mjs';

import { isReturnInTransit } from '../../shared/return-replacement.mjs';

const staleAfterMs = 48 * 60 * 60 * 1000;
const openShipment = new Set(['confirmed', 'processing', 'on_way']);

export function buildActionQueue(orders, now = Date.now(), replacements = new Map()) {
  const entries = [];
  const replaced = new Set(orders.map((order) => order.replacementOfId).filter(Boolean));
  for (const order of orders) {
    if (order.deletedAt || order.carrierDeletedAt || order.status === 'delivered') continue;
    const parsed = Date.parse(order.updatedAt);
    const updated = Number.isFinite(parsed) ? parsed : null;
    let kind;
    if(order.darbStatus==='released'){
      kind='released';
    } else if (!order.carrierDeletedAt && isReturnInTransit(order.darbStatus)) {
      kind = 'returning';
    } else if (order.status === 'cancelled' && (!order.darbStatus||['cancelled','canceled'].includes(order.darbStatus)) && !order.carrierDeletedAt && replacements.get(order.id)?.length && !replaced.has(order.id)) {
      kind = 'replacement';
    } else if (['returned', 'cancelled'].includes(order.status) && (!order.darbStatus||['returned','cancelled','canceled','return'].includes(order.darbStatus)) && !replaced.has(order.id)) {
      kind = 'replacementReview';
    } else if (['returned','cancelled'].includes(order.status) && order.darbStatus && !['cancelled','canceled','return','returned','not_found'].includes(order.darbStatus)) {
      kind='review';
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
  const priority = { review: 0, failed: 1, postponed: 3, ready: 2, replacement: 4, replacementReview: 5, returning: 6, released: 7, stale: 8 };
  const due=e=>['postponed','failed'].includes(e.kind)&&e.order.followUp?.at ? Date.parse(e.order.followUp.at+'+02:00'):Infinity;
  return entries.sort((a,b)=>Number(due(b)<=now)-Number(due(a)<=now)||priority[a.kind] - priority[b.kind] ||
    (a.updated ?? Infinity) - (b.updated ?? Infinity) || a.order.id.localeCompare(b.order.id));
}
