
import { useState } from 'react';
import { ChevronDown, ArrowLeft, Wallet, PackageCheck } from 'lucide-react';
import { orderNumber, orderTotal, money, type Order } from './api';

export function Collections({orders,open}:{orders:Order[];open:(o:Order)=>void}){
  const [group,setGroup]=useState<'due'|'reversed'|'unassigned'>('due');
  const delivered=orders.filter(o=>o.status==='delivered');
  const buckets={
    due:delivered.filter(o=>orderTotal(o)-o.paid>0.0005),
    reversed:orders.filter(o=>['cancelled','returned'].includes(o.status)&&o.paid>0),
    unassigned:delivered.filter(o=>!o.agentId)
  };
  const gross=delivered.reduce((s,o)=>s+orderTotal(o),0);
  const collected=delivered.reduce((s,o)=>s+Math.min(o.paid,orderTotal(o)),0);
  const pct=gross?Math.round(100*collected/gross):0;
  const labels={due:'متبقٍ',reversed:'دفعات الراجع والملغي',unassigned:'بدون مندوبة'};
  return <details className="ops-box ledger-box">
    <summary><Wallet size={21}/><span>مراجعة التحصيل<small>المسلّمات غير المؤرشفة · {delivered.length} طلب</small></span><strong>{pct}٪ محصّل</strong><ChevronDown size={16}/></summary>
    <div className="ops-body"><p>المحصّل المسجّل {money(collected)} من {money(gross)}. طابقه مع كشف درب السبيل قبل التسوية.</p>
      <progress max={gross||1} value={collected} aria-label="نسبة التحصيل"/>
      <footer>{(['due','reversed','unassigned'] as const).map(k=><button key={k} onClick={()=>setGroup(k)} aria-pressed={group===k}>{labels[k]} · {buckets[k].length}</button>)}</footer>
      {group==='unassigned'&&<small>تشمل طلبات المدير. وجود طلب هنا لا يعني استحقاق عمولة.</small>}
      {buckets[group].length===0?<p>لا توجد طلبات في هذا القسم.</p>:buckets[group].map(o=><button key={o.id} className="ledger-row" onClick={()=>open(o)}><PackageCheck size={16}/><span><bdi>{orderNumber(o)}</bdi> · {o.city}<small>{o.paymentMethod||'طريقة غير مسجلة'} · {o.agentName||'بدون مندوبة'}</small></span><strong>{group==='due'?'متبقٍ ':group==='reversed'?'دُفع ':'القيمة '}{money(group==='due'?orderTotal(o)-o.paid:group==='reversed'?o.paid:orderTotal(o))}</strong><ArrowLeft size={15}/></button>)}
    </div>
  </details>;
}

export function ParcelArt(){
  return <svg aria-hidden="true" viewBox="0 0 200 160" className="parcel-art" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
    <path strokeDasharray="3 6" d="M8 118C42 159 184 154 189 85Q192 42 141 37" />
    <g className="parcel"><path fill="#926940" d="M49 62l54-27 53 27v57l-53 27-54-27z"/><path fill="#c49b65" d="M49 62l54-27 53 27-53 27z"/><path fill="#70482e" d="M103 89l53-27v57l-53 27z"/><path fill="#f6d39a" d="M68 52l14-7 54 27v20l-14 7V79z"/><path d="M60 102l20 10m-20-3 12 6"/></g>
    <path d="M29 31v16m-8-8h16M163 16v10m-5-5h10"/><circle cx="176" cy="127" r="3"/>
  </svg>
}
