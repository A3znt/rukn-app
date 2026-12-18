import {useState} from 'react';
import {api,orderNumber,type Order} from './api';
import type {ReplacementSuggestion} from './replacement-orders.mjs';
import {redirectText} from '../../shared/parcel-redirect.mjs';
import CopyButton from './CopyButton';

function RouteCard({source,match,onOpen}:{source:Order;match:ReplacementSuggestion;onOpen:(o:Order)=>void}){
 const {order:target,sameCity}=match;
 const [state,setState]=useState<'idle'|'busy'|'ok'|'error'>('idle');
 const [error,setError]=useState('');
 const message=redirectText(source,target);
 async function check(){
  setState('busy');
  try{
   const result=await api<{message:string}>('checkRedirect',{id:source.id,targetId:target.id});
   if(result.message!==message)throw Error('تغيّرت بيانات الطلبيات. حدّث القائمة.');
   setState('ok');
  }catch(e){setError(e instanceof Error?e.message:'تعذّر التحقق من الشحنتين');setState('error')}
 }
 return <article>
  <strong>{orderNumber(target)} · {target.customer}</strong>
  <span>{sameCity?'نفس المدينة':'مدينة أخرى'} · {target.city} {target.area!==target.city&&target.area}</span>
  {message?<><div className="route-codes"><span>الملغاة <bdi>{source.shipmentReference}</bdi></span><span>الجديدة <bdi>{target.shipmentReference}</bdi></span></div>
   <button type="button" className="btn ghost" disabled={state==='busy'} onClick={check}>{state==='busy'?'جارٍ التحقق…':'تحقّق من الشحنتين في درب السبيل'}</button>
   {state==='ok'&&<small role="status">تطابقت الأكواد والمدن والحالات عند التحقق. يلزم تأكيد الدعم لإتمام النقل.</small>}
   {state==='error'&&<small role="alert">{error}</small>}
   {(state==='ok'||state==='idle')&&<>
    <details><summary>معاينة رسالة الدعم</summary><p dir="rtl">{message}</p></details>
    <CopyButton caption="نسخ رسالة دعم درب السبيل" label="رسالة دعم درب السبيل" value={message}/>
   </>}
   {state==='idle'&&<small>الأكواد حسب آخر مزامنة في ركن.</small>}
  </>:<small>يلزم كودان مختلفان من درب السبيل ومدينة لكل شحنة. لا تنشئ شحنة إضافية.</small>}
  <button type="button" className="btn ghost" onClick={()=>onOpen(target)}>فتح الطلب المطابق</button>
 </article>
}

export default function ReplacementSuggestions({source,suggestions,onOpen}:{
 source:Order; suggestions:ReplacementSuggestion[]; onOpen:(order:Order)=>void;
}){
 const [query,setQuery]=useState('');
 const [route,setRoute]=useState<'all'|'local'|'other'>('all');
 const matches=suggestions.filter(({order:o,sameCity})=>(route==='all'||sameCity===(route==='local'))&&
  [orderNumber(o),o.city,o.area,o.customer,o.shipmentReference,o.phone].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  .sort((a,b)=>Number(b.sameCity)-Number(a.sameCity)||Number(b.existingShipment)-Number(a.existingShipment));
 return <section id="parcel-matches" className="detail-section parcel-matches" aria-label="إعادة توجيه الطرد">
  <h3>إعادة توجيه الطرد · {source.city}</h3>
  <p>نفس المنتجات والمقاسات والكميات لزبون آخر. التوجيه يتم عبر دعم درب السبيل فقط. النسخ لا يغيّر الشحنة.</p>
  {!suggestions.length?<p>لا توجد طلبية منتظرة مطابقة ضمن طلباتك.</p>:<>
   <nav className="payment-jumps" aria-label="مدينة المستلم">{(['all','local','other'] as const).map(k=><button key={k} type="button" aria-pressed={k===route} onClick={()=>setRoute(k)}>{{all:'الكل',local:'نفس المدينة',other:'مدينة أخرى'}[k]} ({suggestions.filter(m=>k==='all'||m.sameCity===(k==='local')).length})</button>)}</nav>
   <input type="search" value={query} aria-label="بحث في الطلبيات المطابقة" onChange={e=>setQuery(e.target.value)} placeholder="اسم، رقم، مدينة أو كود"/>
   {!matches.length&&<p>لا توجد نتيجة لهذا البحث.</p>}
   {matches.map(match=><RouteCard key={[source.updatedAt,match.order.id,match.order.updatedAt].join(':')} source={source} match={match} onOpen={onOpen}/>)}
  </>}
 </section>
}
