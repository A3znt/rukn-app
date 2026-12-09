function normalize(value) {
  return String(value ?? '').toLowerCase().normalize('NFKD')
    .replace(/\p{M}|ـ/gu, '').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) % 16))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function matchesArchivedOrder(order, query, displayNumber) {
  const words = normalize(query).split(' ').filter(Boolean);
  if (!words.length) return true;
  const fields = [
    displayNumber, order.orderNumber, order.customer, order.city, order.area,
    order.address, order.product, order.sku, order.agentName, order.createdByName,
    order.shipmentReference, order.previousShipmentReference, order.phone,
    ...(order.additionalPhones ?? []),
    ...(order.items ?? []).flatMap(item => [item.product, item.sku]),
  ].map(normalize);
  return words.every(word => fields.some(value => value.includes(word) ||
    (/\d/.test(word) && value.replace(/ /g, '').includes(word))));
}

export function archivedShipmentText(order) {
  if (order.carrierDeletedAt) return 'حُذفت الشحنة من درب السبيل';
  if (order.darbStatus === 'not_found') return 'لم يعثر درب السبيل على المرجع';
  if (order.shipmentReference) return 'حُذف السجل من ركن فقط';
  return 'لا يوجد رقم شحنة حالي في السجل';
}
