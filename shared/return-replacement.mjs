import {carrierStage} from './shipment-stage.mjs';
const returningStatuses = new Set(['returning', 'return_in_transit', 'راجعة_في_الطريق', 'راجع_في_الطريق']);

export const isReturnInTransit = (value) => returningStatuses.has(String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_'));

export function canReplaceReturnedOrder(order) {
  return Boolean(order && !order.deletedAt && !order.carrierDeletedAt && !isReturnInTransit(order.darbStatus) &&
    ['returned', 'cancelled'].includes(order.status) && (!order.darbStatus||['cancelled','returned'].includes(carrierStage(order.darbStatus))) && !order.paymentReview &&
    !(Number(order.paid || 0) > 0) && !order.commissionEarnedAt && !order.commissionPaidAt);
}
