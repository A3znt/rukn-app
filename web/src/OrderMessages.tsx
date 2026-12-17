import {driverPhone,messageFor,type ContactTrace} from './order-message';
import {useState} from 'react';
import {MessagesSquare} from 'lucide-react';
import {type Order} from './api';
import {displayStage} from './order-view';
import {stageNames} from '../../shared/shipment-stage.mjs';
import CopyButton from './CopyButton';
import './order-messages.css';

export function RowMessage({order,open}:{order:Order;open:()=>void}){
 if(displayStage(order)==='postponed')return <div className="row-message"><button type="button" className="copy-button" onClick={open} aria-label="مراجعة رسالة التأجيل ونسخها">التأجيل</button></div>
 return <div className="row-message"><CopyButton caption="رسالة" value={messageFor(order)} label="رسالة الزبون"/></div>
}
export default function OrderMessages({order,trace,loading,drift}:{order:Order;trace?:ContactTrace;loading?:boolean;drift?:boolean}){
 const [kind,setKind]=useState<'status'|'address'|'team'>('status');
 const delayed=displayStage(order)==='postponed';
 const text=messageFor(order,kind,trace);
 const wait=delayed&&loading&&kind==='status';
 return <details className="order-messages" open={delayed||undefined}><summary><MessagesSquare size={18}/> {delayed?"رسالة التأجيل":"رسائل جاهزة"} <strong>{stageNames[displayStage(order)]}</strong></summary>
 <div>{(['status','address','team'] as const).map(k=><button key={k} aria-pressed={k===kind} onClick={()=>setKind(k)}>{{status:'للزبون',address:'تأكيد العنوان',team:'للفريق'}[k]}</button>)}</div>
 {kind==='team'&&<small>للاستخدام الداخلي فقط. قد يتضمن سبب التعذّر من الناقل.</small>}
 {drift?<p role="alert">تغيّرت حالة الشحنة. زامن الطلب قبل نسخ الرسالة.</p>:wait?<p role="status">نتحقق من رقم المندوب…</p>:<>
 {delayed&&kind==='status'&&<small>{driverPhone(trace)?'النص يشمل رقم مندوب التوصيل.':'رقم المندوب غير متاح. يمكنك نسخ الرسالة بدونه.'}</small>}
 <textarea readOnly rows={7} aria-label="معاينة الرسالة" value={text} onFocus={e=>e.target.select()}/>
 <CopyButton caption="نسخ النص" key={text} value={text} label={kind==='team'?'ملخص الفريق':'رسالة الزبون'}/>
 <small>النسخ لا يرسل رسالة SMS.</small></>}
 </details>
}
