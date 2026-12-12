import { useState } from 'react';
import { Activity, ArrowLeft, ReceiptText, MessageSquare, Smartphone, Truck } from 'lucide-react';
import { money, orderNumber, orderTotal, type Bootstrap, type Order } from './api';
import './review.css';

export default function ReviewDesk({data, open, team}: {data:Bootstrap; open:(order:Order)=>void; team:()=>void}) {
  const [active, select] = useState(-1);
  const report = data.shippingReport;
  const syncTime = Date.parse(report?.finishedAt || '');
  const late = !syncTime || Date.now() - syncTime > 12 * 60_000;
  const failed = new Set(report?.failedIds);
  const invoices = report?.invoices || {};
  const missing = data.agents.filter(a => a.enabled && a.devices === 0);
  const sections = [
    {icon:Truck, title:'الشحن', note:'طلبات تعذّر تحديثها أو تحتاج مراجعة قبل الشحن.', rows:data.orders.filter(o=>failed.has(o.id) || o.status==='attention').map(o=>({o, detail:o.shippingError || 'تعذّر التحديث في آخر جولة'}))},
    {icon:ReceiptText, title:'فرق الفواتير', note:'مقارنة إجمالي ركن قبل الدفعات ببنود المنتجات والتوصيل والتغليف في '+Object.keys(invoices).length+' فاتورة. راجع الخصومات قبل التسوية.', rows:data.orders.flatMap(o=>{
      const billed = invoices[o.id];
      if (billed == null || Date.parse(o.updatedAt) > syncTime) return [];
      const total = orderTotal(o);
      const diff = Math.round((billed-total)*1000)/1000;
      return diff ? [{o,detail:'ركن '+money(total)+' · درب السبيل '+money(billed)+' · '+(diff>0?'زيادة ':'نقص ')+money(Math.abs(diff))}] : [];
    })},
    {icon:MessageSquare, title:'الرسائل', note:'راجع سجل رِسالة قبل إعادة الإرسال لتفادي الخصم مرتين.', rows:data.orders.flatMap(o=>{
      const issues = (['confirmationSms','onWaySms','postponementSms'] as const).map((field,i)=>{
        const reason = o[field]==='unknown' ? 'النتيجة غير مؤكدة' : o[field]==='failed' ? o[(field+'Error') as keyof Order]==='InsufficientCredit' ? 'نقص الرصيد وقت الإرسال' : 'تعذّر الإرسال أو التسليم' : o[field]==='needs_key' ? 'بانتظار التفعيل' : '';
        return reason ? ['التأكيد','الطريق','التأجيل'][i]+' · '+reason : '';
      }).filter(Boolean);
      return issues.length ? [{o,detail:issues.join('، ')}] : [];
    })},
    {icon:Smartphone,title:'دون إشعارات هاتف',note:missing.length ? missing.map(a=>a.name).join('، ')+' — يلزم تفعيل الإشعارات من هاتف كل مندوبة والسماح بها في المتصفح.' : 'لا توجد حسابات نشطة دون اشتراك مسجّل.',rows:[]}
  ];
  const current=sections[active];
  return <section className="review-desk" aria-label="مراجعة التشغيل">
    <header><strong><Activity size={19}/> متابعة ركن</strong><span className={late || report?.failed || report?.skipped?'delayed':''}>{report ? 'آخر مزامنة '+new Date(syncTime).toLocaleTimeString('ar-LY',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Tripoli'})+' · '+report.succeeded+' من '+(report.attempted+report.skipped)+(late?' · متأخرة':'') : 'بانتظار المزامنة'}</span></header>
    <div className="review-tabs">{sections.map(({icon:Icon,title,rows},i)=><button key={title} aria-expanded={active===i} onClick={()=>select(active===i?-1:i)}><Icon size={19}/><b>{i===3?missing.length:i===1&&!report?.invoices?'—':rows.length}</b><span>{title}</span></button>)}</div>
    {current && <div className="review-list" key={active}><p>{current.note}</p>{active===3 ? <button onClick={team}>إدارة الفريق <ArrowLeft size={16}/></button> : current.rows.length ? current.rows.map(({o,detail})=><button key={o.id} onClick={()=>open(o)}><span><bdi>{orderNumber(o)}</bdi> · {o.city}<small>{detail}</small></span><ArrowLeft size={16}/></button>) : <p>{active===1&&!Object.keys(invoices).length?'لم تصل بيانات الفواتير بعد.':'لا توجد حالات للمراجعة في البيانات المتاحة.'}</p>}</div>}
  </section>;
}
