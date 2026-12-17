// Suggestions are deliberately read-only. Carrier cancellation is not proof
// that a parcel is available or eligible to be redirected.
const text = (value) => typeof value === 'string' ? value.trim() : '';
const city = (value) => text(value).replace(/\s+/g, ' ').toLowerCase();
const time = (value) => { const ms = Date.parse(value); return Number.isFinite(ms) ? ms : Infinity; };

function basketKey(order) {
  const items = Array.isArray(order.items) && order.items.length ? order.items : [order];
  const quantities = new Map();
  for (const item of items) {
    const product = text(item.warehouseProductId);
    const variant = text(item.warehouseVariantId);
    // Do not assume free-text products or incomplete variant data match.
    if (!product || !variant || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return null;
    const key = JSON.stringify([product, variant]);
    const quantity = (quantities.get(key) || 0) + item.quantity;
    if (!Number.isSafeInteger(quantity)) return null;
    quantities.set(key, quantity);
  }
  return JSON.stringify([...quantities].sort(([left], [right]) => left.localeCompare(right)));
}

export function buildReplacementSuggestions(orders) {
  const pending = new Map();
  const linked=new Set(orders.filter(o=>!o.deletedAt).map(o=>o.replacementOfId).filter(Boolean));
  const cancelled = [];
  for (const order of orders) {
    if (order.deletedAt || order.carrierDeletedAt) continue;
    if (order.status === 'cancelled') {
      if (!linked.has(order.id)&&(!order.darbStatus || ['cancelled','canceled'].includes(order.darbStatus))) cancelled.push(order);
      continue;
    }
    const existingShipment = Boolean(text(order.shipmentReference));
    const pendingCarrier = order.status === 'confirmed' && order.darbStatus === 'pending' && existingShipment;
    const waitingToSend = order.status === 'attention' && order.readyToRetry === true &&
      !existingShipment && !order.shippingError && !order.shipmentId;
    if ((!pendingCarrier && !waitingToSend)||order.paymentReview||order.replacementOfId||order.shippingError) continue;
    const key = basketKey(order);
    if (!key) continue;
    const group = pending.get(key) || [];
    group.push({ order, existingShipment });
    pending.set(key, group);
  }
  const suggestions = new Map();
  for (const source of cancelled) {
    const candidates = (pending.get(basketKey(source)) || [])
      .filter(({ order }) => order.id !== source.id &&
        (!source.shipmentReference || source.shipmentReference !== order.shipmentReference))
      .map(({ order, existingShipment }) => ({
        order,
        existingShipment,
        sameCity: Boolean(city(source.city)) && city(source.city) === city(order.city),
      }))
      .sort((left, right) => Number(left.existingShipment) - Number(right.existingShipment) ||
        Number(right.sameCity) - Number(left.sameCity) ||
        time(left.order.createdAt) - time(right.order.createdAt) || left.order.id.localeCompare(right.order.id));
    suggestions.set(source.id, candidates);
  }
  return suggestions;
}
