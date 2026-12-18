import {useState} from 'react';
import type {DayActivity} from './order-view';

export default function ActivityChart({days,onInspect}:{days:DayActivity[];onInspect:(date:string)=>void}){
 const [chosen,setChosen]=useState('');
 const picked=days.find(d=>d.label===chosen);
 const total=days.reduce((s,day)=>s+day.count,0);
 const max=Math.max(1,...days.map(d=>d.count));
 return <section className="week-card" aria-label="حركة الطلبات">
   <header><div><h2>الطلبات المسجّلة</h2><small>آخر 7 أيام بتوقيت ليبيا</small></div><strong aria-live="polite">{picked?.count??total}<small>{picked?.label||'الإجمالي'}</small></strong></header>
   <div className="week-bars" role="group" aria-label="عدد الطلبات في كل يوم">
   {days.map((day,i)=><button type="button" key={day.date} aria-label={day.label+" · "+day.count+" طلب"} aria-pressed={day.label===chosen} onClick={()=>setChosen(day.label===chosen?'':day.label)}>
     <b>{day.count}</b><svg viewBox="0 0 28 100" width="28" height="100" aria-hidden="true">
     <rect width="28" height="100" rx="7" fill="#f4ede4"/>
     {day.count>0&&<rect x="0" y={100-100*day.count/max} width="28" height={100*day.count/max} rx={Math.min(7,50*day.count/max)} fill={day.label===chosen?'#604330':'#b58a51'}/>}</svg>
     <span>{i===days.length-1?'اليوم':day.label.split(' ')[0]}</span></button>)}
   </div>
   <footer>{picked?<button className="inspect-day" onClick={()=>onInspect(picked.date)}>عرض طلبات {picked.label} ←</button>:'اختر يومًا لعرض طلباته، بما فيها الملغاة.'}</footer>
 </section>
}
