import { canCorrectShipment } from './shipment-recovery.mjs';

// Visibility alone does not grant delete permission; reassigned records stay protected.
function agentOwnsUnpaidOrder(actor, order) {
  return actor?.role === 'agent' && Boolean(actor.id) &&
    order?.agentId === actor.id && order.createdById === actor.id &&
    !order.deletedAt && !order.carrierDeletedAt &&
    Number(order.paid ?? 0) === 0 && !order.commissionEarnedAt && !order.commissionPaidAt &&
    Number(order.commissionAmount ?? 0) === 0;
}

export function canAgentTrashOrder(actor, order) {
  return agentOwnsUnpaidOrder(actor, order) &&
    !order.shipmentId && !order.shipmentReference && !order.previousShipmentReference &&
    !order.darbStatus && !order.lastShipmentResentAt && !order.shipmentResendCount &&
    !(order.shippingError || '').startsWith('قد تكون الشحنة أُنشئت.') && canCorrectShipment(order);
}

// UI hint only: the server also looks up the exact shipment and confirms its live status.
export function canAgentDeletePendingShipment(actor, order) {
  return agentOwnsUnpaidOrder(actor, order) &&
    order.status === 'confirmed' && order.darbStatus === 'pending' &&
    Boolean(String(order.shipmentReference || '').trim()) &&
    /^[a-f0-9]{24}$/i.test(order.shipmentId || '');
}
