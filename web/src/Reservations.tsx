import {useState} from 'react';
import {CalendarDays,ChevronDown} from 'lucide-react';
import type {Reservation} from './api';
import {localPhone} from '../../shared/phone.mjs';
import './reservations.css';

export const todayLY=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Tripoli'}).format(new Date());
export function afterDays(days:number) {
  const date=new Date(todayLY());
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}
export function Schedule({date,change,existing}:{date?:string;change:(day?:string)=>void;existing:boolean}) {
  return <div className="booking">
    {!existing&&<div className="booking-switch">
      <button type="button" aria-pressed={date===undefined} onClick={()=>change()}>شحن الآن</button>
      <button type="button" aria-pressed={date!==undefined} onClick={()=>change(afterDays(30))}><CalendarDays size={17}/>حجز لوقت لاحق</button>
    </div>}
    {date!==undefined&&<>
      <label>موعد تجهيز الطلب<input type="date" min={todayLY()} value={date} onChange={e=>change(e.target.value)}/></label>
      <div className="booking-options">{[7,14,30].map(n=><button type="button" key={n} aria-pressed={afterDays(n)===date} onClick={()=>change(afterDays(n))}>بعد {n} {n===7?'أيام':'يوم'}</button>)}</div>
      <small>نذكّرك يوم الموعد بتوقيت ليبيا. تأكيدك مطلوب قبل الشحن. الحجز لا يخصم من المخزون ولا يضمن يوم الوصول.</small>
    </>}
  </div>
}
export default function Reservations({rows,busy,edit,cancel}:{rows:Reservation[];busy:boolean;edit:(r:Reservation,send:boolean)=>void;cancel:(r:Reservation)=>void}) {
  const [query,setQuery]=useState('');
  const today=todayLY();
  const due=rows.filter(r=>r.date<=today).length;
  const visible=rows.filter(({order:o})=>[o.customer,o.city,o.phone,localPhone(o.phone),o.product].some(x=>x.includes(query.trim())));
  return <details className="bookings" open={due>0}>
    <summary><CalendarDays size={20}/>الحجوزات <b>{rows.length}</b><small>{due?due+' بانتظار التأكيد':rows.length?'أقرب موعد '+rows[0].date:'للتسليم لاحقًا'}</small><ChevronDown size={17}/></summary>
    {!rows.length?<p>من «طلب جديد» اختر «حجز لوقت لاحق» وحدّد الموعد.</p>:<>
      {rows.length>4&&<input type="search" aria-label="بحث في الحجوزات" placeholder="الاسم أو الهاتف أو المدينة" value={query} onChange={e=>setQuery(e.target.value)}/>}
      {!visible.length&&<p>لا يوجد حجز مطابق</p>}
      {visible.map(r=><article key={r.order.id}>
        <header><strong>{r.order.customer} · {r.order.city}</strong><time data-due={r.date<=today}>{r.date===today?'اليوم':r.date<today?'فات الموعد · '+r.date:r.date}</time></header>
        <span>{r.order.items?.map(i=>i.product+' × '+i.quantity).join('، ')}</span>
        <small><bdi>{localPhone(r.order.phone)}</bdi> · سجّله {r.name}</small>
        <div>{r.date<=today&&<button className="btn primary" disabled={busy} onClick={()=>edit(r,true)}>مراجعة للشحن</button>}
        <button className="btn ghost" disabled={busy} onClick={()=>edit(r,false)}>تعديل الحجز</button>
        <button className="booking-cancel" disabled={busy} onClick={()=>{if(window.confirm('إلغاء حجز '+r.order.customer+'؟'))cancel(r)}}>إلغاء الحجز</button></div>
      </article>)}
    </>}
  </details>
}
