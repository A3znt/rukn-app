import { useState } from 'react';
import { orderNumber, type Order } from './api';
import type { ActionEntry, ActionKind } from './action-queue.mjs';
import './action-queue.css';
import { orderAssignee } from './order-follow-up.mjs';

const groups: Record<ActionKind, { label: string; next: string }> = {
  review: { label: 'تحتاج مراجعة', next: 'راجع الطلب وحالة الشحنة في درب السبيل قبل أي إعادة إرسال.' },
  failed: { label: 'تعذّر التوصيل', next: 'راجع سبب التعذّر وحدّد الإجراء المناسب مع المندوبة.' },
  ready: { label: 'جاهزة لإعادة الإرسال', next: 'راجع البيانات المحفوظة وتأكد من عدم وجود شحنة قبل الإرسال.' },
  replacement: { label: 'ملغاة ولها بدائل', next: 'طابق المنتج والكمية وراجع الطلب البديل؛ لن تُعاد توجيه الشحنة تلقائيًا.' },
  replacementReview: { label: 'راجعة أو ملغية', next: 'راجع السبب. لو كان خللًا فنيًا وتأكدت إن الزبون ما زال يبيها، افتح الطلب وجهّز بديل.' },
  returning: { label: 'راجعة في الطريق', next: 'استنى تأكيد الرجوع قبل ما تسجّل طلبية بديلة.' },
  postponed: { label: 'مؤجلة', next: 'راجع سبب التأجيل وموعد المتابعة.' },
  stale: { label: 'بدون تحديث في ركن منذ 48 ساعة', next: 'تحقق من آخر حالة للشحنة في درب السبيل.' },
};
const groupKeys = Object.keys(groups) as ActionKind[];
const timestamp = new Intl.DateTimeFormat('ar-LY', { dateStyle: 'short', timeStyle: 'short' });

export default function ActionQueuePage({ entries, onOpen }: {
  entries: ActionEntry[];
  onOpen: (order: Order) => void;
}) {
  const [filter, setFilter] = useState<ActionKind | 'all'>('all');
  const visible = entries.filter((entry) => filter === 'all' || entry.kind === filter);
  return <section className="panel action-queue" aria-label="قائمة الطلبات التي تحتاج إجراء">
    <div className="filters action-queue-filters" role="group" aria-label="فلترة حسب سبب المتابعة">
      <button type="button" className={filter === 'all' ? 'selected' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>الكل ({entries.length})</button>
      {groupKeys.map((key) => <button type="button" key={key} aria-pressed={filter === key}
        className={filter === key ? 'selected' : ''} onClick={() => setFilter(key)}>
        {groups[key].label} ({entries.filter((entry) => entry.kind === key).length})
      </button>)}
    </div>
    {!visible.length ? <p className="action-queue-empty" role="status">{filter === 'all' ? 'ما فيش طلبيات تحتاج إجراء توا.' : 'ما فيش طلبيات في التصنيف هذا.'}</p> :
      <ul className="action-queue-list" aria-label="طلبات المتابعة">
        {visible.map(({ order, kind, updated }) => {
          const reason = order.darbStatus === 'not_found' ? 'حالة الشحنة بانتظار التحقق.' :
            kind === 'review' ? order.shippingError || order.carrierReason :
            ['failed', 'postponed', 'replacement', 'replacementReview', 'returning'].includes(kind) ? order.manualCancellationReason || order.carrierReason : '';
          const followUp = orderAssignee(order);
          return <li className="action-queue-row" key={order.id}>
            <div>
              <h2><bdi>{orderNumber(order)}</bdi> · {groups[kind].label}</h2>
              <p>المتابعة: {followUp} · آخر تحديث في ركن: {updated === null ? 'غير متوفر' : timestamp.format(updated)}</p>
              {order.darbStatus && <p>حالة درب السبيل: <bdi>{order.darbStatus === 'not_found' ? 'بانتظار التحقق' : order.darbStatus}</bdi></p>}
              {reason && <p>السبب: {reason}</p>}
              <p className="action-queue-next">{groups[kind].next}</p>
            </div>
            <button type="button" className="btn ghost" aria-label={`فتح الطلب ${orderNumber(order)}`} onClick={() => onOpen(order)}>فتح الطلب</button>
          </li>;
        })}
      </ul>}
  </section>;
}
