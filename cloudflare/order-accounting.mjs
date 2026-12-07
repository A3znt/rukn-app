export const carrierArchivedOrder = (order) => Boolean(order.deletedAt && order.carrierAutoArchivedAt);
export const canSettleOrderCommission = (order) =>
  order.status === 'delivered' && (!order.deletedAt || carrierArchivedOrder(order)) &&
  Boolean(order.commissionEarnedAt) && !order.commissionPaidAt && Number(order.commissionAmount) > 0;
