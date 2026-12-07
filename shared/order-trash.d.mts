type TrashActor = { role: string; id: string };
type TrashOrder = {
  status: string; agentId?: string; createdById?: string; deletedAt?: string;
  shipmentId?: string; shipmentReference?: string; previousShipmentReference?: string;
  carrierDeletedAt?: string; darbStatus?: string; shippingError?: string; readyToRetry?: boolean;
  lastShipmentResentAt?: string; shipmentResendCount?: number;
  paid?: number; commissionAmount?: number; commissionEarnedAt?: string; commissionPaidAt?: string;
};
export function canAgentDeletePendingShipment(actor: TrashActor, order: TrashOrder): boolean;
export function canAgentTrashOrder(actor: TrashActor, order: TrashOrder): boolean;
