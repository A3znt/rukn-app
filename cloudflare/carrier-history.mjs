import { darb, exactShipment } from './core.mjs';

const normalize = (value) => String(value || '').trim().toLowerCase().replace(/[\s-]+/g,'_');
const allowed = {
  info:'معلومات الشحنة',referenced:'تحديث المرجع',assigned:'إسناد الشحنة',accepted:'قبول الشحنة',rejected:'رفض الشحنة',booked:'تم قبول الطلب', released:'تم الإفراج عنها', pending:'معلّقة', processing:'قيد المعالجة', on_way:'في الطريق', out_for_delivery:'خرجت للتوصيل',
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
  const rows = Array.isArray(payload) ? payload : payload?.timeline ?? payload?.results;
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
function statusRow(value, when = '') {
  const code = normalize(value);
  return code ? [{ label: Object.hasOwn(allowed,code) ? allowed[code] : 'حالة غير مصنّفة', at:time(when) }] : [];
}
export async function carrierHistory(order) {
  const reference = String(order?.shipmentReference || '');
  if (order?.deletedAt || order?.carrierDeletedAt || order?.darbStatus === 'not_found' || !/^[a-zA-Z0-9_-]{1,80}$/.test(reference)) {
    throw new Error('لا توجد شحنة نشطة يمكن قراءة سجلها.');
  }
  try {
    const history = await darb('GET', '/api/local/shipments/timeline/' + encodeURIComponent(reference));
    if(history?._id && order.shipmentId && String(history._id)!==String(order.shipmentId))throw Error('مرجع مختلف');
    const rows = normalizeCarrierHistory(history);
    if (rows.length) return { source:'timeline', rows };
  } catch (error) {
    // Do not add load while the carrier is rate-limiting requests.
    if (error?.status === 429) return { source:'stored', rows:statusRow(order.darbStatus) };
  }
  try {
    const shipment = exactShipment(await darb('GET', '/api/local/shipments/?reference=' + encodeURIComponent(reference)), reference);
    if (shipment?.status && (!order.shipmentId || shipment._id === order.shipmentId)) {
      return { source:'carrier', rows:statusRow(shipment.status, shipment.statusUpdatedAt || shipment.statusChangedAt) };
    }
  } catch { /* Keep the distinction between an unavailable carrier and an unchanged shipment. */ }
  return { source:'stored', rows:statusRow(order.darbStatus) };
}
