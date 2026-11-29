import { useEffect, useMemo, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import { api } from './api';
import { exportCustomerHistoryCsv } from './customer-history-export.mjs';

interface HistoryRow { phone: string; phoneKind: string; customer: string; orderNumber: string; createdAt: string;
  outcome: string; status: string; cancellationReason: string; city: string; area: string; product: string;
  creator: string; shipmentReference: string; archived: boolean }

export default function CustomerHistoryPanel({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    void api<HistoryRow[]>('customerHistory').then((result) => { if (active) setRows(result); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'تعذر جلب سجل الزبائن.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const visible = useMemo(() => rows.filter((row) => [row.phone, row.customer, row.orderNumber, row.city, row.cancellationReason]
    .some((value) => value.includes(query.trim()))), [rows, query]);
  const uniquePhones = new Set(rows.map((row) => row.phone)).size;
  function download() {
    const url = URL.createObjectURL(new Blob([exportCustomerHistoryCsv(visible)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = `rukn-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="drawer-layer"><button className="drawer-scrim" aria-label="إغلاق سجل الزبائن" onClick={onClose} />
    <section className="drawer customer-history-drawer" role="dialog" aria-modal="true" aria-label="سجل أرقام الزبائن">
      <div className="drawer-head"><div><span className="overline">من أول طلب محفوظ في ركن</span><h2>سجل أرقام الزبائن</h2></div><button className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={21} /></button></div>
      <div className="drawer-body"><p>كل رقم أساسي أو إضافي في سطر مستقل، مع حالة الطلب الحالية وسبب الإلغاء أو التعذر المسجل. يشمل السجل الطلبات الموجودة في المحذوفات.</p>
        <div className="customer-history-stats"><strong>{uniquePhones} رقم مختلف</strong><span>{rows.length} سجل رقم وطلب</span></div>
        <div className="customer-history-tools"><label className="search"><Search size={17} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="بحث برقم أو اسم أو كود" /></label><button className="btn primary" disabled={loading || !visible.length} onClick={download}><Download size={16} /> تنزيل CSV ({visible.length})</button></div>
        {loading && <p>جارٍ تحميل السجل…</p>}{error && <p className="form-error" role="alert">{error}</p>}
        {!loading && !error && !visible.length && <p>لا توجد أرقام مطابقة.</p>}
        <div className="customer-history-list">{visible.slice(0, 250).map((row, index) => <article key={`${row.orderNumber}-${row.phone}-${index}`} className="customer-history-row"><div><strong dir="ltr">{row.phone}</strong><span>{row.customer} · {row.phoneKind}</span></div><div><b>{row.outcome}</b><small>{row.cancellationReason || (row.outcome === 'قيد المتابعة' ? 'الطلب قيد المتابعة' : '—')}</small></div><div><span>{row.orderNumber} · {row.city}</span><small>{row.createdAt ? new Date(row.createdAt).toLocaleDateString('ar-LY') : ''}{row.archived ? ' · في المحذوفات' : ''}</small></div></article>)}</div>
        {visible.length > 250 && <small>نعرض أول 250 سطرًا هنا. ملف CSV يحتوي كل النتائج المطابقة.</small>}
      </div>
    </section>
  </div>;
}
