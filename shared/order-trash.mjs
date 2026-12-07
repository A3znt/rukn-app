import { canCorrectShipment } from './shipment-recovery.mjs';

// Visible orders can include reassigned records; that alone does not grant deletion.
export function canAgentTrashOrder(actor, order) {
  return actor?.role === 'agent' && Boolean(actor.id) &&
    order?.agentId === actor.id && order.createdById === actor.id &&
    !order.deletedAt && !order.shipmentId && !order.shipmentReference &&
    !order.previousShipmentReference && !order.carrierDeletedAt && !order.darbStatus &&
    !order.lastShipmentResentAt && !order.shipmentResendCount &&
    Number(order.paid ?? 0) === 0 && !order.commissionEarnedAt && !order.commissionPaidAt &&
    Number(order.commissionAmount ?? 0) === 0 && !(order.shippingError || '').startsWith('قد تكون الشحنة أُنشئت.') && canCorrectShipment(order);
}
