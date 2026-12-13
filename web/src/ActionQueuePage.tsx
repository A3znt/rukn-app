import {useState} from 'react';
import {AlarmClock,ArrowLeft,CalendarClock,CheckCheck,ChevronLeft,MapPin,Phone,RotateCcw,Search,Truck,UserRound,X,ClipboardCheck} from 'lucide-react';
import {orderNumber,type Order} from './api';
import type {ActionEntry,ActionKind} from './action-queue.mjs';
import {carrierLabel} from './carrier-label.mjs';
import {localPhone} from '../../shared/phone.mjs';

const groups:Record<ActionKind,string>={
 review:'مراجعة الشحنة',failed:'تعذّر التوصيل',ready:'جاهز للإرسال',replacement:'بديل متاح',
 replacementReview:'مراجعة الإرجاع',returning:'راجع في الطريق',postponed:'مؤجل',stale:'تجاوز 48 ساعة',released:'تم الإفراج عنها'
};
const buckets=[
 {key:'calls',label:'تواصل',icon:Phone,types:['postponed','failed']},
 {key:'carrier',label:'تحقّق',icon:ClipboardCheck,types:['review','ready','stale','released']},
 {key:'returns',label:'إرجاع',icon:RotateCcw,types:['replacement','replacementReview','returning']}
];
const date=new Intl.DateTimeFormat('ar-LY',{day:'numeric',month:'short',timeZone:'Africa/Tripoli'});
export default function ActionQueuePage({entries,onOpen}:{entries:ActionEntry[];onOpen:(order:Order)=>void}){
 const [focus,setFocus]=useState('');
 const [q,setQ]=useState('');
 const [reason,setReason]=useState('');
 const needle=q.trim().toLowerCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16));
 const matches=entries.filter(({order:o})=>[orderNumber(o),o.customer,o.agentName,o.createdByName,o.city,o.area,o.phone,localPhone(o.phone),o.shipmentReference].join(' ').toLowerCase().includes(needle));
 const category=buckets.find(b=>b.key===focus);
 const scope=matches.filter(e=>!category||category.types.includes(e.kind));
 const visible=scope.filter(e=>!reason||reason===e.kind);
 function reset(){setFocus('');setQ('');setReason('')}
 return <section className="tasks" aria-label="متابعة الطلبات">
   <div className="task-heading"><h1>متابعة الطلبات</h1><b>{entries.length}</b>{(focus||q||reason)&&<button onClick={reset}>عرض الكل</button>}</div>
   <div className="task-tiles">{buckets.map(({key,label,icon:Icon,types})=><button key={key} data-group={key} aria-pressed={focus===key} onClick={()=>{setFocus(key===focus?'':key);setReason('')}}>
    <Icon size={19}/><strong>{matches.filter(e=>types.includes(e.kind)).length}</strong><span>{label}</span></button>)}</div>
   <div className="task-tools"><label><Search size={17}/><input aria-label="بحث في المتابعة" placeholder="كود، مدينة، زبون…" type="search" value={q} onChange={e=>{setQ(e.target.value);setReason('')}}/>{q&&<button aria-label="إفراغ البحث" onClick={()=>setQ('')}><X size={16}/></button>}</label>
   <select aria-label="سبب المتابعة" value={reason} onChange={e=>setReason(e.target.value)}><option value="">كل الأسباب</option>
    {Array.from(new Set(scope.map(e=>e.kind))).map(k=><option value={k} key={k}>{groups[k]} ({scope.filter(e=>e.kind===k).length})</option>)}</select></div>
   {!visible.length&&<div className="task-blank"><CheckCheck size={26}/><p>{entries.length?'لا توجد طلبات مطابقة':'اكتملت المتابعة'}</p>{entries.length>0&&<button onClick={reset}>عرض الكل</button>}</div>}
   <div className="task-list">{visible.map(({kind,order:o,updated})=>{
    const calls=kind==='postponed'||kind==='failed';
    const assigned=o.agentName||o.createdByName||'غير مسند';
    const due=calls&&o.followUp?.at;
    const label=kind==='replacementReview'?o.status==='cancelled'?'ملغي':'مرتجع':groups[kind];
    const info=kind==='released'?'سجّل الناقل الإفراج عن الشحنة. راجع سجلّها قبل أي إجراء.':kind==='stale'?'لم تتغيّر بيانات الطلب في ركن منذ 48 ساعة على الأقل.':kind==='review'?['cancelled','returned'].includes(o.status)?'حالة ركن تختلف عن شركة التوصيل. راجع السجل.':o.shippingError||'راجع بيانات الشحنة.':kind==='returning'?'بانتظار تأكيد الرجوع.':o.carrierReason||o.manualCancellationReason||(calls?'لم يذكر الناقل السبب.':'راجع سجل الشحنة.');
    return <article key={o.id} data-type={buckets.find(b=>b.types.includes(kind))?.key}>
     <div className="task-top"><bdi>{orderNumber(o)}</bdi><span>{label}</span>{updated&&<time title="آخر تعديل للطلب">{date.format(updated)}</time>}</div>
     <button className="task-open" onClick={()=>onOpen(o)} aria-label={'فتح الطلب '+orderNumber(o)}><strong>{o.customer}</strong><ChevronLeft size={19}/></button>
     <div className="task-meta"><span><MapPin size={14}/>{o.city}{o.area&&o.city!==o.area?'، '+o.area:''}</span><span><UserRound size={14}/>{assigned}</span></div>
     <p>{info}</p>
     {due&&<div className="task-due"><CalendarClock size={16}/><bdi>{due.replace('T',' ')}</bdi>{Date.parse(due+'+02:00')<=Date.now()?' · حان الموعد':''}</div>}
     <footer><small>{kind==='stale'?<AlarmClock size={15}/>:<Truck size={15}/>}{carrierLabel(o.darbStatus)===label?'درب السبيل':carrierLabel(o.darbStatus)}{o.shipmentReference&&<bdi>#{o.shipmentReference}</bdi>}</small>
       {calls&&o.phone&&<a href={'tel:'+localPhone(o.phone)} aria-label={'اتصال بالزبون للطلب '+orderNumber(o)}><Phone size={16}/></a>}
       <button onClick={()=>onOpen(o)}>التفاصيل <ArrowLeft size={15}/></button></footer>
    </article>
   })}</div>
 </section>
}
