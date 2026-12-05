import { darb } from './core.mjs';

const normalize = (value) => String(value || '').trim().toLowerCase().replace(/[\s-]+/g,'_');
const allowed = {
  pending:'معلّقة', processing:'قيد المعالجة', on_way:'في الطريق', out_for_delivery:'خرجت للتوصيل',
  postponed:'مؤجلة', delayed:'مؤجلة', rescheduled:'أُعيدت الجدولة', 'مؤجل':'مؤجلة',
  delivery_failed:'تعذّر التوصيل', undelivered:'تعذّر التوصيل', failed:'تعذّر التوصيل',
  delivered:'تم التسليم', completed:'تم التسليم', 'تم_التسليم':'تم التسليم',
  returned:'راجعة', return:'حركة إرجاع', returning:'راجعة في الطريق', return_in_transit:'راجعة في الطريق',
  cancelled:'ملغية', canceled:'ملغية',
};
const time = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/i.test(value)) return '';
  const stamp = Date.parse(value);
  return Number.isFinite(stamp) ? new Date(stamp).toISOString() : '';
};
export function normalizeCarrierHistory(payload) {
  const rows = Array.isArray(payload) ? payload : payload?.results;
  if (!Array.isArray(rows)) throw new Error('درب السبيل لم يرجع سجلًا قابلًا للعرض.');
  const unique = new Map();
  for (const [index,row] of rows.entries()) {
    if (!row || typeof row !== 'object') continue;
    const code = normalize(row.status || row.type);
    if (!/^[\p{L}\p{N}_]{1,60}$/u.test(code)) continue;
    const at = time(row.timestamp || row.createdAt || row.date);
    const carrierId = typeof row._id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(row._id) ? row._id : '';
    const key = carrierId || (at ? code+':'+at : String(index));
    if (!unique.has(key)) unique.set(key, { label: Object.hasOwn(allowed,code) ? allowed[code] : 'حركة غير مصنّفة', at });
  }
  return [...unique.values()].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,50);
}
export async function carrierHistory(order) {
  const reference = String(order?.shipmentReference || '');
  if (order?.deletedAt || order?.carrierDeletedAt || order?.darbStatus === 'not_found' || !/^[a-zA-Z0-9_-]{1,80}$/.test(reference)) {
    throw new Error('لا توجد شحنة نشطة يمكن قراءة سجلها.');
  }
  const history = await darb('GET', '/api/local/shipments/timeline/' + encodeURIComponent(reference));
  return normalizeCarrierHistory(history);
}
