import { canSettleOrderCommission, carrierArchivedOrder } from './order-accounting.mjs';
import { productSubtotal } from './core.mjs';

const amount = (value) => Number(value || 0);
const isDelivered = (order) => order.status === 'delivered';

export function commissionSummary(orders) {
  const active = orders.filter((order) => !order.deletedAt && order.status !== 'cancelled');
  const earned = orders.reduce((sum, order) => sum + (isDelivered(order) && order.commissionEarnedAt ? amount(order.commissionAmount) : 0), 0);
  const paid = orders.reduce((sum, order) => sum + (order.commissionPaidAt ? amount(order.commissionAmount) : 0), 0);
  const due = orders.reduce((sum, order) => sum + (canSettleOrderCommission(order) ? amount(order.commissionAmount) : 0), 0);
  const paidThenReturned = orders.reduce((sum, order) => sum + (order.commissionPaidAt && !isDelivered(order) ? amount(order.commissionAmount) : 0), 0);
  return { assigned: active.length, delivered: active.filter(isDelivered).length, earned, paid, due, paidThenReturned };
}

export function financeSummary(orders) {
  const active = orders.filter((order) => !order.deletedAt && !['cancelled', 'returned'].includes(order.status));
  const delivered = orders.filter(order => isDelivered(order) && (!order.deletedAt || carrierArchivedOrder(order)));
  const pending = active.filter(order => !isDelivered(order));
  const archivedDeposits = orders.filter(order => carrierArchivedOrder(order) &&
    !['delivered', 'cancelled', 'returned'].includes(order.status)).reduce((sum, order) => sum + amount(order.paid), 0);
  const ledger = [...delivered, ...pending];
  const total = (order) => productSubtotal(order) + amount(order.deliveryFee);
  const merchandise = (items) => items.reduce((sum, order) => sum + productSubtotal(order), 0);
  const merchandiseLine = (status) => {
    const items = pending.filter(order => order.status === status);
    return { orders: items.length, value: merchandise(items) };
  };
  const outstanding = (items) => items.reduce((sum, order) => sum + Math.max(0, total(order) - amount(order.paid)), 0);
  return {
    activeOrders: active.length, deliveredOrders: active.filter(isDelivered).length, pendingOrders: pending.length,
    resentShipments: orders.filter((order) => !order.deletedAt).reduce((sum, order) => sum + amount(order.shipmentResendCount), 0),
    merchandise: {
      delivered: merchandise(delivered),
      undelivered: merchandise(pending),
      processing: merchandiseLine('processing'),
      postponed: merchandiseLine('postponed'),
    },
    activeGross: ledger.reduce((sum, order) => sum + total(order), 0),
    deliveredGross: delivered.reduce((sum, order) => sum + total(order), 0),
    pendingGross: pending.reduce((sum, order) => sum + total(order), 0),
    collected: ledger.reduce((sum, order) => sum + amount(order.paid), 0) + archivedDeposits,
    outstanding: outstanding(ledger), deliveredOutstanding: outstanding(delivered), pendingOutstanding: outstanding(pending),
    deliveryCharged: ledger.reduce((sum, order) => sum + amount(order.deliveryFee), 0),
    smsCost: orders.reduce((sum, order) => sum + amount(order.confirmationSmsCost) + amount(order.onWaySmsCost) + amount(order.postponementSmsCost), 0),
    returnedCollected: orders.filter((order) => ['cancelled', 'returned'].includes(order.status)).reduce((sum, order) => sum + amount(order.paid), 0),
  };
}
