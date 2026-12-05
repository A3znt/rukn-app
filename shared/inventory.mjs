export function stockKey(productId, variantId) {
  return JSON.stringify([productId, variantId]);
}

export function stockWarnings(items, stock) {
  const grouped = new Map();
  for (const item of items) {
    if (!item.warehouseProductId || !item.warehouseVariantId || !Number.isInteger(item.quantity) || item.quantity <= 0) continue;
    const key = stockKey(item.warehouseProductId, item.warehouseVariantId);
    const previous = grouped.get(key);
    grouped.set(key, { key, name: item.product, requested: (previous?.requested || 0) + item.quantity });
  }
  const indexed = new Map(stock.map((row) => [stockKey(row.productId, row.variantId), row]));
  return [...grouped.values()].map((row) => {
    const entry = indexed.get(row.key);
    return { ...row, stock: entry, shortage: entry ? Math.max(0, row.requested - entry.ready) : null };
  });
}

export function stockStatus(stock) {
  if (!stock) return 'untracked';
  if (!stock.ready) return 'empty';
  return stock.ready <= stock.threshold ? 'low' : 'ready';
}
