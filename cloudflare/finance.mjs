import { productSubtotal } from './core.mjs';

const amount = (value) => Number(value || 0);
const isDelivered = (order) => order.status === 'delivered';

export function commissionSummary(orders) {
  const active = orders.filter((order) => !order.deletedAt && order.status !== 'cancelled');
  const earned = orders.reduce((sum, order) => sum + (isDelivered(order) && order.commissionEarnedAt ? amount(order.commissionAmount) : 0), 0);
  const paid = orders.reduce((sum, order) => sum + (order.commissionPaidAt ? amount(order.commissionAmount) : 0), 0);
  const due = orders.reduce((sum, order) => sum + (!order.deletedAt && isDelivered(order) && order.commissionEarnedAt && !order.commissionPaidAt ? amount(order.commissionAmount) : 0), 0);
  const paidThenReturned = orders.reduce((sum, order) => sum + (order.commissionPaidAt && !isDelivered(order) ? amount(order.commissionAmount) : 0), 0);
  return { assigned: active.length, delivered: active.filter(isDelivered).length, earned, paid, due, paidThenReturned };
}

export function financeSummary(orders) {
  const active = orders.filter((order) => !order.deletedAt && !['cancelled', 'returned'].includes(order.status));
  const delivered = active.filter(isDelivered);
  const pending = active.filter((order) => order.status !== 'delivered');
  const total = (order) => productSubtotal(order) + amount(order.deliveryFee);
  const outstanding = (items) => items.reduce((sum, order) => sum + Math.max(0, total(order) - amount(order.paid)), 0);
  return {
    activeOrders: active.length, deliveredOrders: delivered.length, pendingOrders: pending.length,
    resentShipments: orders.filter((order) => !order.deletedAt).reduce((sum, order) => sum + amount(order.shipmentResendCount), 0),
    activeGross: active.reduce((sum, order) => sum + total(order), 0),
    deliveredGross: delivered.reduce((sum, order) => sum + total(order), 0),
    pendingGross: pending.reduce((sum, order) => sum + total(order), 0),
    collected: active.reduce((sum, order) => sum + amount(order.paid), 0),
    outstanding: outstanding(active), deliveredOutstanding: outstanding(delivered), pendingOutstanding: outstanding(pending),
    deliveryCharged: active.reduce((sum, order) => sum + amount(order.deliveryFee), 0),
    smsCost: orders.reduce((sum, order) => sum + amount(order.confirmationSmsCost) + amount(order.onWaySmsCost) + amount(order.postponementSmsCost), 0),
    returnedCollected: orders.filter((order) => ['cancelled', 'returned'].includes(order.status)).reduce((sum, order) => sum + amount(order.paid), 0),
  };
}
