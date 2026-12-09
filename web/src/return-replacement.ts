import type { Order, OrderInput } from './api';

export function replacementDraft(order: Order, defaultServiceId: string): OrderInput {
  return {
    id: crypto.randomUUID(), replacementOfId: order.id,
    source: order.source, customer: order.customer, phone: order.phone,
    additionalPhones: [...(order.additionalPhones || [])], city: order.city, area: order.area, address: order.address,
    product: order.product, quantity: order.quantity, unitPrice: order.unitPrice,
    warehouseProductId: order.warehouseProductId || '', warehouseVariantId: order.warehouseVariantId || '',
    items: order.items?.map(({ product, quantity, unitPrice, warehouseProductId, warehouseVariantId }) =>
      ({ product, quantity, unitPrice, warehouseProductId, warehouseVariantId })),
    paid: 0, deliveryFee: 0, paymentMethod: order.paymentMethod, weightKg: order.weightKg,
    notes: '', serviceId: order.serviceId || defaultServiceId,
  };
}
