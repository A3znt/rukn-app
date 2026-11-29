export function customerPhone(value) {
  const digits = String(value || '').replace(/[\s()+-]/g, '');
  if (/^0(?:91|92|93|94)\d{7}$/.test(digits)) return `218${digits.slice(1)}`;
  return /^218(?:91|92|93|94)\d{7}$/.test(digits) ? digits : '';
}

export function orderPhones(order) {
  return [...new Set([order.phone, ...(order.additionalPhones || [])].map(customerPhone).filter(Boolean))];
}

export function deliveryOutcome(order) {
  if (order.status === 'delivered' && !order.deletedAt) return 'استلم';
  if (['cancelled', 'returned', 'delivery_failed'].includes(order.status) || order.deletedAt) return 'لم يستلم';
  return 'قيد المتابعة';
}

export function customerHistoryRows(orders) {
  return orders.flatMap((order) => orderPhones(order).map((number, index) => ({
    phone: `0${number.slice(3)}`, phoneKind: index === 0 ? 'أساسي' : 'إضافي',
    customer: order.customer || '', orderNumber: order.orderNumber || '', createdAt: order.createdAt || '',
    outcome: deliveryOutcome(order), status: order.status || '',
    cancellationReason: ['cancelled', 'returned', 'delivery_failed'].includes(order.status)
      ? String(order.manualCancellationReason || order.carrierReason || 'غير مسجل') : '',
    city: order.city || '', area: order.area || '', product: order.product || '',
    creator: order.createdByName || '', shipmentReference: order.shipmentReference || '',
    archived: Boolean(order.deletedAt),
  })));
}

export function customerPhoneSummary(orders, rawPhone) {
  const number = customerPhone(rawPhone);
  if (!number) throw new Error('رقم الهاتف غير صحيح.');
  const matches = orders.filter((order) => orderPhones(order).includes(number))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return { count: matches.length, delivered: matches.filter((order) => deliveryOutcome(order) === 'استلم').length,
    notReceived: matches.filter((order) => deliveryOutcome(order) === 'لم يستلم').length,
    latestStatus: matches[0]?.status || '', latestReason: matches[0]?.manualCancellationReason || matches[0]?.carrierReason || '' };
}

const normalized = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
function itemSignature(order) {
  const items = Array.isArray(order.items) && order.items.length ? order.items : [order];
  return items.map((item) => [item.warehouseProductId || '', item.warehouseVariantId || '',
    normalized(item.product), Number(item.quantity || 0)].join(':')).sort().join('|');
}

export function recentDuplicate(orders, draft, now = Date.now()) {
  const phones = orderPhones(draft);
  if (!phones.length) return null;
  const signature = itemSignature(draft);
  return orders.find((order) => order.id !== draft.id && !order.deletedAt &&
    !['cancelled', 'returned'].includes(order.status) &&
    (order.status !== 'delivered' || (now - Date.parse(order.createdAt || '') <= 60 * 60_000 && now - Date.parse(order.createdAt || '') >= 0)) &&
    orderPhones(order).some((number) => phones.includes(number)) &&
    normalized(order.city) === normalized(draft.city) && normalized(order.area) === normalized(draft.area) &&
    normalized(order.address) === normalized(draft.address) && itemSignature(order) === signature) || null;
}

