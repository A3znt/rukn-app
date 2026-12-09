import { useState, type ReactNode } from 'react';
import { money, orderNumber, orderTotal, type Order } from './api';
import { archivedShipmentText, matchesArchivedOrder } from './trash-search.mjs';
import './trash-dialog.css';

const format = new Intl.DateTimeFormat('ar-LY', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Tripoli' });
function dateLabel(value?: string) {
  const stamp = Date.parse(value || '');
  return Number.isFinite(stamp) ? format.format(stamp) : '';
}

export default function TrashDialog({ orders, busy, onClose, onRestore, onDeleteShipment, renderStatus }: {
  orders: Order[]; busy: boolean; onClose: () => void; onRestore: (order: Order) => void;
  onDeleteShipment: (order: Order) => void; renderStatus: (order: Order) => ReactNode;
}) {
  const [query, setQuery] = useState('');
  const visible = orders.filter(o => matchesArchivedOrder(o, query, orderNumber(o)));
  return <div className="confirm-layer">
    <section className="confirm-card archive-dialog" role="dialog" aria-modal="true" aria-labelledby="archive-title">
      <header className="archive-row">
        <div><h3 id="archive-title">المحذوفات</h3><p>راجع تفاصيل الطلب من غير ما تسترجعه.</p></div>
        <button className="btn ghost" onClick={onClose}>إغلاق</button>
      </header>
      <label className="archive-search">بحث في المحذوفات
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="المنتج، المنطقة، الزبون أو كود الطلب" />
      </label>
      <p className="archive-meta" role="status">النتائج: {visible.length} من {orders.length}</p>
      {!visible.length && <p>{orders.length ? 'لا توجد طلبات محذوفة مطابقة للبحث.' : 'لا توجد طلبات محذوفة.'}</p>}
      <div className="archive-list">{visible.map(o => {
        const place = [...new Set([o.city, o.area].filter(Boolean))].join('، ');
        const items = o.items?.length ? o.items : o.product ? [{ product: o.product, quantity: o.quantity, sku: o.sku }] : [];
        const deleted = dateLabel(o.deletedAt);
        const opened = dateLabel(o.createdAt);
        const phones = [...new Set([o.phone, ...(o.additionalPhones ?? [])].filter(Boolean))];
        const reason = o.manualCancellationReason || o.carrierReason;
        return <article className="archive-order" key={o.id}>
          <div className="archive-row"><strong>{o.customer || 'الزبون غير مسجّل'} · <bdi>{orderNumber(o)}</bdi></strong>{renderStatus(o)}</div>
          <div>{items.length ? items.map((item, i) => <div key={i}>{item.product} × {item.quantity}{item.sku && <> · <bdi>{item.sku}</bdi></>}</div>) : 'المنتج غير مسجّل'}</div>
          <div>{place || o.address || 'الموقع غير مسجّل'} · {money(orderTotal(o))}</div>
          <div className="archive-meta">{archivedShipmentText(o)}{deleted && <> · الحذف: {deleted}</>}</div>
          <details className="archive-details"><summary>تفاصيل الطلبية المحذوفة</summary><dl>
            {o.address && <><dt>العنوان الكامل</dt><dd>{o.address}</dd></>}
            {phones.length > 0 && <><dt>أرقام التواصل</dt><dd>{phones.map(phone => <bdi key={phone}>{phone}{' '}</bdi>)}</dd></>}
            {(o.createdByName || o.agentName) && <><dt>أُدخل بواسطة</dt><dd>{o.createdByName || o.agentName}</dd></>}
            {opened && <><dt>تاريخ الطلب</dt><dd>{opened}</dd></>}
            {o.shipmentReference && <><dt>رقم الشحنة</dt><dd><bdi>{o.shipmentReference}</bdi></dd></>}
            {o.previousShipmentReference && o.previousShipmentReference !== o.shipmentReference && <><dt>رقم الشحنة السابق</dt><dd><bdi>{o.previousShipmentReference}</bdi></dd></>}
            {reason && <><dt>ملاحظة الحالة</dt><dd>{reason}</dd></>}
            {o.notes && <><dt>ملاحظات الطلب</dt><dd>{o.notes}</dd></>}
          </dl></details>
          <div className="archive-actions">
            <button className="btn ghost" disabled={busy} onClick={() => onRestore(o)}>استعادة السجل</button>
            {o.shipmentReference && !o.carrierDeletedAt && <button className="btn ghost" disabled={busy} onClick={() => onDeleteShipment(o)}>حذف من درب السبيل</button>}
          </div>
        </article>;
      })}</div>
    </section>
  </div>;
}
