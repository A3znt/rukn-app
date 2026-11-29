import { csvCell } from './order-export.mjs';

const headers = ['رقم الهاتف', 'نوع الرقم', 'الزبون', 'كود الطلب', 'تاريخ الطلب', 'الاستلام',
  'حالة الطلب', 'سبب الإلغاء أو التعذر', 'المدينة', 'المنطقة', 'المنتج', 'أدخلته', 'كود درب السبيل', 'في المحذوفات'];

export function exportCustomerHistoryCsv(rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push([
    row.phone, row.phoneKind, row.customer, row.orderNumber, row.createdAt, row.outcome,
    row.status, row.cancellationReason, row.city, row.area, row.product, row.creator,
    row.shipmentReference, row.archived ? 'نعم' : 'لا',
  ].map(csvCell).join(','));
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}
