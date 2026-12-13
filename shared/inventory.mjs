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

export function needsPacking(order) {
  return !order.deletedAt && !order.carrierDeletedAt &&
    ['confirmed','processing'].includes(order.status) &&
    !['released','returning','return_in_transit','not_found','cancelled','canceled','returned','completed','delivered'].includes(order.darbStatus);
}

// Planning only. Count each live order once, even when several lines share a variant.
export function demandPlan(orders, stock) {
  const groups=new Map();
  for (const order of orders) {
    if(!needsPacking(order)) continue;
    for(const line of order.items?.length ? order.items : [order]) {
      if(!Number.isInteger(line.quantity)||line.quantity<1)continue;
      const linked=Boolean(line.warehouseProductId && line.warehouseVariantId);
      const key=linked?stockKey(line.warehouseProductId,line.warehouseVariantId):JSON.stringify(['unlinked',line.product,line.sku]);
      const group=groups.get(key)||{key,name:line.product,requested:0,orders:[],linked};
      group.requested+=line.quantity;
      if(!group.orders.includes(order.id)) group.orders.push(order.id);
      groups.set(key,group);
    }
  }
  const index=new Map(stock.map(row=>[stockKey(row.productId,row.variantId),row]));
  return [...groups.values()].map(group=>{
    const row=index.get(group.key);
    const shortage=row?Math.max(0,group.requested-row.ready):null;
    return {...group,row,shortage,make:row?Math.max(0,shortage-row.making):null};
  }).sort((a,b)=>(b.shortage??0)-(a.shortage??0)||b.requested-a.requested);
}
