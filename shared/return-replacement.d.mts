export function isReturnInTransit(value?: string): boolean;
export function canReplaceReturnedOrder(order?: { deletedAt?: string; carrierDeletedAt?: string; darbStatus?: string; status?: string; paid?: number; commissionEarnedAt?: string; commissionPaidAt?: string } | null): boolean;
