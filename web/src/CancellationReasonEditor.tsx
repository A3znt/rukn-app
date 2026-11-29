import { useEffect, useState } from 'react';
import type { Order } from './api';

export default function CancellationReasonEditor({ order, busy, onSave }: {
  order: Order; busy: boolean; onSave: (reason: string) => void;
}) {
  const [reason, setReason] = useState(order.manualCancellationReason || '');
  useEffect(() => setReason(order.manualCancellationReason || ''), [order.id, order.manualCancellationReason]);
  return <div className="detail-section cancellation-reason-editor">
    <h3>سبب عدم الاستلام</h3>
    {order.carrierReason && <p>سبب درب السبيل: {order.carrierReason}</p>}
    <label className="field">التوضيح المسجل في ركن<textarea rows={2} maxLength={280} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="مثلاً: الزبون ألغى الطلب أو تعذر التواصل معه" /></label>
    <small>يظهر هذا السبب في سجل أرقام الزبائن وملف CSV. لا يغيّر سبب درب السبيل.</small>
    <button type="button" className="btn ghost" disabled={busy || reason.trim() === (order.manualCancellationReason || '')} onClick={() => onSave(reason.trim())}>حفظ السبب</button>
  </div>;
}
