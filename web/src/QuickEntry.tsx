import { useState } from 'react';
import { ClipboardPaste, ChevronDown, Check, Trash2 } from 'lucide-react';
import { extractOrder } from './intake';
import { money, type OrderInput, type WarehouseProduct } from './api';

export default function QuickEntry({form,locations,products,apply,saved,discard,restored}:{
  form:OrderInput; locations:{city:string;areas:string[]}[]; products:WarehouseProduct[];
  apply:(patch:Partial<OrderInput>)=>void; saved:string; discard:()=>void; restored:boolean;
}){
  const [message,setMessage]=useState('');
  const [expanded,setExpanded]=useState(false);
  const [ask,setAsk]=useState(false);
  const p=extractOrder(message,locations,products);
  const patch:Partial<OrderInput>={};
  if(!form.customer&&p.customer) patch.customer=p.customer;
  if(!form.phone&&p.phone){patch.phone=p.phone;if(!form.additionalPhones?.length)patch.additionalPhones=p.additionalPhones;}
  if(!form.city&&p.city)patch.city=p.city;
  if(!form.area&&p.area&&(!form.city||form.city===p.city))patch.area=p.area;
  if(!form.address&&p.address)patch.address=p.address;
  if(!form.warehouseProductId&&form.items?.length===1&&p.item)Object.assign(patch,p.item,{items:[p.item]});
  const preview=[patch.customer,patch.phone,...(patch.additionalPhones||[]),patch.city,patch.area,patch.address,patch.product&&patch.product+' × '+patch.quantity+' · '+money(Number(patch.unitPrice)*Number(patch.quantity))].filter(Boolean);
  return <section className="quick-entry">
    <button type="button" className="quick-title" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><ClipboardPaste size={20}/>تعبئة من رسالة الزبون<ChevronDown size={18}/></button>
    {expanded&&<div className="quick-body">
      <textarea aria-label="رسالة الزبون" maxLength={3000} rows={5} placeholder={'الاسم: محمد علي\n0912345678\nطرابلس، عين زارة\nالعنوان: بجانب المدرسة\nطاولة كومبو عدد 2'} value={message} onChange={e=>setMessage(e.target.value)}/>
      <small>نملأ الخانات الفارغة فقط. راجع العنوان والصنف والكمية قبل التأكيد.</small>
      {message.trim()&&<div className="found-fields" aria-live="polite">{preview.length?preview.map((v,i)=><bdi key={i}>{v}</bdi>):'ما لقيناش بيانات واضحة لخانات فارغة. تقدر تكمل يدويًا.'}</div>}
      <button type="button" className="btn primary" disabled={!preview.length} onClick={()=>{apply(patch);setExpanded(false);setMessage('')}}>تطبيق البيانات <Check size={16}/></button>
    </div>}
    {saved&&<div className="draft-line"><small role="status">{restored?'استعدنا مسودتك · ':''}{saved}</small>
      {ask?<><button type="button" onClick={()=>{discard();setAsk(false);setMessage('')}}>تأكيد المسح</button><button type="button" onClick={()=>setAsk(false)}>رجوع</button></>:<button type="button" onClick={()=>setAsk(true)}><Trash2 size={15}/>مسح</button>}</div>}
  </section>
}
