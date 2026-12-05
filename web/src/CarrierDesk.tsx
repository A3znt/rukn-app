import { useState } from 'react';
import { Clock3, History, Radio, Truck } from 'lucide-react';
import { api, type Order, type ShippingReport } from './api';
import './carrier-desk.css';

const stamp = new Intl.DateTimeFormat('ar-LY', { dateStyle:'short', timeStyle:'short', timeZone:'Africa/Tripoli' });
const formatStamp = (value:string) => Number.isFinite(Date.parse(value)) ? stamp.format(new Date(value)) : 'غير متوفر';

export function CarrierDesk({ report }: { report?:ShippingReport | null }) {
  const parsed = Date.parse(report?.finishedAt || '');
  const delayed = Number.isFinite(parsed) && Date.now() - parsed > 12 * 60_000;
  const issues = Boolean(report?.failed || report?.skipped || delayed);
  return <section className={'carrier-desk'+(issues?' has-issues':'')} aria-label="متابعة مزامنة درب السبيل">
    <span className="carrier-desk-icon"><Radio size={20} aria-hidden="true" /></span>
    <div><h2>متابعة مزامنة درب السبيل</h2><p>يفحص ركن الشحنات دوريًا كل خمس دقائق. هذا وقت فحص ركن، مش وقت تحديث الشحنة عند الشركة.</p>
      {delayed && <p role="status">متأخرة: ما وصلش تقرير فحص حديث.</p>}
      {report?.rateLimited && <p role="status">درب السبيل قيّد الطلبات، فوقف ركن بقية الفحص في الجولة هذي. {report.retryAfter ? 'المحاولة بعد ' + formatStamp(report.retryAfter) + ' مع أقرب جولة.' : 'المحاولة التالية مع الفحص الدوري.'}</p>}</div>
    <dl><div><dt>آخر جولة</dt><dd>{report ? formatStamp(report.finishedAt) : 'بانتظار أول تقرير'}</dd></div>
      {report && <><div><dt>فحصها ركن</dt><dd>{report.succeeded} من {report.attempted + report.skipped}</dd></div><div><dt>تعذّر أو تأجّل فحصها</dt><dd>{report.failed + report.skipped}</dd></div></>}
    </dl>
  </section>;
}

type CarrierStep = { label:string; at:string };
export function CarrierHistory({ order }: { order:Order }) {
  const [history,setHistory]=useState<{ source:'timeline'|'carrier'|'stored'; rows:CarrierStep[] }>();
  const rows = history?.rows;
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  async function load() {
    setLoading(true);setError('');
    try {setHistory(await api<{ source:'timeline'|'carrier'|'stored'; rows:CarrierStep[] }>('carrierHistory',{id:order.id}));}
    catch {setError('ما قدرناش نجيب سجل درب السبيل توا. حالة الطلب في ركن ما تغيّرتش.');}
    finally {setLoading(false);}
  }
  if (!order.shipmentReference || order.carrierDeletedAt || order.darbStatus==='not_found') return null;
  return <section className="carrier-history" aria-label="سجل الشحنة من درب السبيل">
    <div className="carrier-history-head"><h4><Truck size={17} aria-hidden="true" /> سجل الشحنة من درب السبيل</h4>
      <button type="button" className="btn ghost" disabled={loading} onClick={()=>void load()}><History size={16} />{loading?'جاري الجلب…':rows?'تحديث السجل':'عرض السجل'}</button></div>
    {error && <p role="alert">{error}</p>}
    {history?.source === 'carrier' && <p role="status">درب السبيل ما رجّعش سجل الحركات. المعروض هو آخر حالة من الشركة.</p>}
    {history?.source === 'stored' && <p role="status">تعذر التحقق من سجل الشركة. المعروض هو آخر حالة محفوظة في ركن، مش تحديث جديد.</p>}
    {rows && !rows.length && <p>لا توجد حالة محفوظة لهذه الشحنة.</p>}
    {rows && rows.length > 0 && <ol>{rows.map(({label,at},index)=><li key={index}><Clock3 size={15} aria-hidden="true" /><strong><bdi>{label}</bdi></strong>
      {at ? <time dateTime={at}>{formatStamp(at)}</time> : <small>الوقت غير متوفر</small>}</li>)}</ol>}
  </section>;
}
