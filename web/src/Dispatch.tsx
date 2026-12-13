import {useState} from 'react';
import {toQR} from 'toqr';
import {ShieldCheck, Printer} from 'lucide-react';
import {api,orderNumber,type Order,type Bootstrap} from './api';

export function ManagerPanel({data,run,busy}:{data:Bootstrap;busy:boolean;run:<T>(task:()=>Promise<T>,success?:string)=>Promise<T>}){
 const accounts=data.actor.manager?[{...data.actor,enabled:true}]:data.managers||[];
 return <>{accounts.map(a=><Manager key={a.id} self={!!data.actor.manager} enabled={a.enabled} name={a.name} username={a.username||''} busy={busy} submit={async(action,body)=>{
   await run(()=>api(action,{...body,id:a.id}),'تم تحديث حساب المسؤول');
 }}/>)}</>;
}
function Manager({self,enabled,name,username,submit,busy}:{self:boolean;enabled:boolean;name:string;username:string;busy:boolean;submit:(action:string,body:Record<string,unknown>)=>Promise<void>}){
 const [pw,setPw]=useState(''),[old,setOld]=useState(''),[repeat,setRepeat]=useState('');
 return <details className="dispatch-card"><summary><ShieldCheck size={21}/><span>مسؤول العمليات · {name}<small>@{username} · {enabled?'نشط':'موقوف'} · بدون عمولة</small></span><b>إدارة الحساب</b></summary>
 <p>إدارة الطلبات والمخزون والمالية والفريق. إنشاء المسؤولين وإيقافهم من حساب المالك فقط.</p>
 <form onSubmit={async e=>{e.preventDefault();if(pw.length<8||repeat!==pw)return;try{await submit(self?'changeMyPassword':'resetAgentPassword',self?{currentPassword:old,newPassword:pw}:{password:pw});setPw('');setRepeat('');setOld('')}catch{/* shown by run */}}}>
 {self&&<input type="password" autoComplete="current-password" required placeholder="كلمة المرور الحالية" value={old} onChange={e=>setOld(e.target.value)}/>}
 <input type="password" autoComplete="new-password" required minLength={8} placeholder="كلمة مرور جديدة · 8 أحرف على الأقل" value={pw} onChange={e=>setPw(e.target.value)}/>
 <input type="password" required autoComplete="new-password" placeholder="تأكيد كلمة المرور" value={repeat} onChange={e=>setRepeat(e.target.value)}/>
 {repeat&&repeat!==pw&&<small>الكلمتان غير متطابقتين</small>}
 <button className="btn primary" disabled={busy||pw.length<8||pw!==repeat}>حفظ كلمة المرور</button>
 {!self&&<button type="button" className="btn ghost" disabled={busy} onClick={()=>{if(confirm(enabled?'إيقاف المسؤول وإنهاء جلساته؟':'تفعيل حساب المسؤول؟'))void submit('setAgentEnabled',{enabled:!enabled}).catch(()=>{})}}>{enabled?'إيقاف الحساب':'تفعيل الحساب'}</button>}
 </form></details>
}
export function Label({order}:{order:Order}){
 const code=orderNumber(order);
 const items=order.items?.length?order.items:[order];
 const summary=items.map(i=>i.product+' × '+i.quantity).join(' · ');
 const matrix=toQR(location.origin+'/#order='+encodeURIComponent(code)),n=Math.sqrt(matrix.length);
 const path=Array.from(matrix,(bit,i)=>bit?'M'+(i%n)+' '+Math.floor(i/n)+'h1v1h-1z':'').join('');
 return <div className="label-face">
 <header><strong>ركن</strong><bdi>{code}</bdi></header>
 <div><svg viewBox={[-4,-4,n+8,n+8].join(' ')} shapeRendering="crispEdges" aria-label="رمز فتح الطلب في ركن"><rect x="-4" y="-4" width={n+8} height={n+8} fill="white"/><path d={path} fill="black"/></svg>
 <section><strong>{order.city} · {order.area}</strong><p>{order.customer}</p><p>درب السبيل <bdi>{order.shipmentReference||'غير مربوط'}</bdi></p></section></div>
 <footer>{summary.length<=105?summary:items.reduce((n,i)=>n+i.quantity,0)+' قطعة · امسح الرمز لعرض الأصناف'}</footer>
 <small>تجهيز داخلي · امسح لفتح ركن</small></div>
}
export function PrintOptions({orders,size,change}:{orders:Order[];size:string;change:(s:string)=>void}){
 const [preview,setPreview]=useState(false);
 const [index,setIndex]=useState(0);
 const pos=Math.min(index,orders.length-1);
 return <div className="print-tools">
 <div><select aria-label="مقاس الملصقات" value={size} onChange={e=>change(e.target.value)}><option value="a4">A4 · 6 ملصقات</option><option value="thermal">حراري · 100 × 150 مم</option></select>
 <button type="button" className="btn ghost" disabled={!orders.length} onClick={()=>{setPreview(!preview);setIndex(0)}}>{preview?'إخفاء المعاينة':'معاينة'}</button></div>
 <small>رمز ركن يفتح الطلب بعد الدخول. اربط ملصق درب السبيل الأصلي من تفاصيل الطلب.</small>
 {preview&&pos>=0&&<div className="label-preview"><Label order={orders[pos]}/><div><button disabled={!pos} onClick={()=>setIndex(pos-1)}>السابق</button>{pos+1} / {orders.length}<button disabled={pos===orders.length-1} onClick={()=>setIndex(pos+1)}>التالي</button></div></div>}
 <button className="btn primary" disabled={!orders.length} onClick={()=>window.print()}><Printer size={17}/>طباعة الملصقات ({orders.length})</button>
 </div>
}
