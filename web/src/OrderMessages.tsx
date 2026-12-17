import {messageFor} from './order-message';
import {useState} from 'react';
import {MessagesSquare} from 'lucide-react';
import {type Order} from './api';
import {displayStage} from './order-view';
import {stageNames} from '../../shared/shipment-stage.mjs';
import CopyButton from './CopyButton';
import './order-messages.css';

export function RowMessage({order}:{order:Order}){
 return <div className="row-message"><CopyButton caption="رسالة" value={messageFor(order)} label="رسالة الزبون"/></div>
}
export default function OrderMessages({order}:{order:Order}){
 const [kind,setKind]=useState<'status'|'address'|'team'>('status');
 const text=messageFor(order,kind);
 return <details className="order-messages"><summary><MessagesSquare size={18}/> رسائل جاهزة <strong>{stageNames[displayStage(order)]}</strong></summary>
 <div>{(['status','address','team'] as const).map(k=><button key={k} aria-pressed={k===kind} onClick={()=>setKind(k)}>{{status:'للزبون',address:'تأكيد العنوان',team:'للفريق'}[k]}</button>)}</div>
 {kind==='team'&&<small>للاستخدام الداخلي فقط. قد يتضمن سبب التعذّر من الناقل.</small>}
 <textarea readOnly rows={7} aria-label="معاينة الرسالة" value={text} onFocus={e=>e.target.select()}/>
 <CopyButton caption="نسخ النص" key={text} value={text} label={kind==='team'?'ملخص الفريق':'رسالة الزبون'}/>
 <small>النسخ لا يرسل رسالة SMS.</small>
 </details>
}
