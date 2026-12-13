import { useState } from 'react';
import type { Order } from './api';
export default function CallLog({order,busy,onAction}:{order:Order;busy:boolean;onAction:(name:string,data:Record<string,unknown>,success:string)=>void}){
  const [note,setNote]=useState('');
  const [at,setAt]=useState('');
  const active=['postponed','delivery_failed'].includes(order.status);
  if(!active&&!order.followUp)return null;
  return <section className="call-log">
    <h3>متابعة الزبون</h3>
    {active&&order.carrierReason&&<p>{order.carrierReason}</p>}
    {order.followUp&&<><p>{order.followUp.by} · {order.followUp.note}</p>
    {order.followUp.at&&<strong>الموعد بتوقيت ليبيا <bdi>{order.followUp.at.replace('T',' ')}</bdi></strong>}</>}
    {!!order.followUpHistory?.length&&<details><summary>المتابعات السابقة</summary>{order.followUpHistory.map(row=><p key={row.id}>{row.by} · {new Date(row.createdAt).toLocaleDateString('ar-LY',{timeZone:'Africa/Tripoli'})} · {row.note}</p>)}</details>}
    {active&&<details><summary>تسجيل نتيجة أو تحديد موعد</summary>
      <label>نتيجة التواصل<textarea maxLength={240} rows={2} placeholder="مثال: اتفقنا نعاود الاتصال غدًا" value={note} onChange={e=>setNote(e.target.value)}/></label>
      <label>تذكير اختياري بتوقيت ليبيا<input type="datetime-local" value={at} onChange={e=>setAt(e.target.value)}/></label>
      <small>الحفظ يستبدل الموعد السابق. اترك الوقت فارغًا لإلغائه. التذكير داخلي ولا يغيّر حالة الشحنة.</small>
      <button type="button" className="btn primary" disabled={busy||!note.trim()} onClick={()=>onAction('saveFollowUp',{note,at,previousId:order.followUp?.id||''},'تم حفظ المتابعة')}>حفظ المتابعة</button>
    </details>}
  </section>;
}
