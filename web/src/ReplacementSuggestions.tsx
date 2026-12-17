import {useState} from 'react';
import {money,orderNumber,orderTotal,type Order} from './api';
import type {ReplacementSuggestion} from './replacement-orders.mjs';
import CopyButton from './CopyButton';

export default function ReplacementSuggestions({source,suggestions,onOpen}:{
 source:Order; suggestions:ReplacementSuggestion[]; onOpen:(order:Order)=>void;
}){
 const [query,setQuery]=useState('');
 const [local,setLocal]=useState(false);
 const matches=suggestions.filter(({order:o,sameCity})=>(!local||sameCity)&&
  [orderNumber(o),o.city,o.area,o.customer,o.shipmentReference,o.phone].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <section id="parcel-matches" className="detail-section parcel-matches" aria-label="اقتراحات بديلة">
  <h3>طلبيات بنفس الأصناف والكميات · {suggestions.length}</h3>
  {!suggestions.length?<p>لا توجد طلبية منتظرة بنفس المنتجات والمقاسات والكميات.</p>:<>
   <p>تأكّد من توفر الطرد الملغي قبل تجهيز طلب آخر. بيانات الدفع والشحن تبقى مستقلة لكل زبون.</p>
   <input type="search" value={query} aria-label="بحث في الطلبيات المطابقة" onChange={e=>setQuery(e.target.value)} placeholder="اسم، رقم، مدينة أو كود"/>
   <label><input type="checkbox" checked={local} onChange={e=>setLocal(e.target.checked)}/> نفس المدينة فقط · {source.city}</label>
   {!matches.length&&<p>لا توجد نتيجة لهذا البحث.</p>}
   {matches.map(({order:o,existingShipment,sameCity})=><article key={o.id}>
    <strong>{orderNumber(o)} · {o.customer}</strong>
    <span>{[o.city,o.area].filter(Boolean).join('، ')} {sameCity?' · نفس المدينة':''}</span>
    <span>الإجمالي {money(orderTotal(o))} · المتبقي {money(Math.max(0,orderTotal(o)-o.paid))}</span>
    <small>{existingShipment?'لديها شحنة بالفعل. راجع درب السبيل لتغيير التوجيه قبل تسليم الطرد.':'جاهزة للإرسال بعد مراجعة بيانات المستلم.'}</small>
    {existingShipment&&<CopyButton caption="نسخ طلب التنسيق" label="طلب التنسيق مع درب السبيل" value={'السلام عليكم، هل يمكن استخدام طرد الشحنة الملغاة '+(source.shipmentReference||orderNumber(source))+' لتجهيز الشحنة القائمة '+o.shipmentReference+' إلى '+o.city+'؟ يرجى تأكيد إمكانية التوجيه قبل التنفيذ، دون إنشاء شحنة إضافية.'}/>}
    <button type="button" className="btn ghost" onClick={()=>onOpen(o)}>{existingShipment?'فتح الشحنة '+o.shipmentReference:'مراجعة وإرسال الطلب '+orderNumber(o)}</button>
   </article>)}
  </>}
 </section>
}
