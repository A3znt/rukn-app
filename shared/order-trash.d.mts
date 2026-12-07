export function canAgentTrashOrder(
  actor: { role: string; id: string },
  order: {
    status: string; agentId?: string; createdById?: string; deletedAt?: string;
    shipmentId?: string; shipmentReference?: string; previousShipmentReference?: string;
    carrierDeletedAt?: string; darbStatus?: string; shippingError?: string; readyToRetry?: boolean;
    lastShipmentResentAt?: string; shipmentResendCount?: number;
    paid?: number; commissionAmount?: number; commissionEarnedAt?: string; commissionPaidAt?: string;
  },
): boolean;
