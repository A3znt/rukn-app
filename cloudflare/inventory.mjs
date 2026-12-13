import { ordersStore } from './runtime.mjs';

const prefix = 'inventory:v1:';
export async function listStock() {
  const rows = await ordersStore().listValues({ prefix });
  return rows.map(({ value }) => value);
}

export async function saveStock(input, store = ordersStore()) {
  const { productId, variantId, ready, making, threshold, version } = input || {};
  if (![productId, variantId].every((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id))) {
    throw new Error('اختر منتجًا وصنفًا صحيحين من الكتالوج.');
  }
  if (![ready, making, threshold].every((amount) => Number.isSafeInteger(amount) && amount >= 0 && amount <= 100000)) {
    throw new Error('أدخل كميات صحيحة من 0 إلى 100000.');
  }
  if (typeof version !== 'string' || version && !/^[a-f0-9-]{36}$/i.test(version)) throw new Error('نسخة المخزون غير صالحة.');
  const key = prefix + productId + ':' + variantId;
  const current = await store.getWithMetadata(key);
  if ((current?.data.version || '') !== version) throw new Error('الكميات تغيّرت من شاشة ثانية. حدّث المخزون قبل الحفظ.');
  const next = { productId, variantId, ready, making, threshold, updatedAt: new Date().toISOString(), version: crypto.randomUUID() };
  if(current){
    const old=current.data;
    next.history=[{ready:old.ready,making:old.making,threshold:old.threshold,updatedAt:old.updatedAt},...(old.history||[])].slice(0,10);
  }
  const write = await store.setJSON(key, next, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true });
  if (!write.modified) throw new Error('الكميات تغيّرت من شاشة ثانية. حدّث المخزون قبل الحفظ.');
  return next;
}
