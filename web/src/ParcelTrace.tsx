import OrderMessages from './OrderMessages';
import {displayStage} from './order-view';
import {carrierStage} from '../../shared/shipment-stage.mjs';
import {useEffect,useState} from 'react';
import {MapPin,Phone,Truck,RefreshCw,ChevronDown,Navigation,Building2} from 'lucide-react';
import {api,money,orderTotal,type Order} from './api';
import CopyButton from './CopyButton';
import {CarrierHistory} from './CarrierDesk';
import {carrierLabel} from './carrier-label.mjs';

type Trace={
 paymentBy:string;cardEnabled:boolean;productCharge:number|null;
 status:string;office:string;officeCurrent:boolean;
 marker:{lat:number;lng:number;label:string;at:string}|null;
 handler:{name:string;role:string;phone:string}|null;
 rows:Array<{label:string;at:string}>;
};
const date=new Intl.DateTimeFormat('ar-LY',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Africa/Tripoli'});
const stamp=(at:string)=>at?date.format(Date.parse(at)):'';
export default function ParcelTrace({order,sync,busyAction}:{order:Order;sync:()=>void;busyAction:boolean}){
 const [revision,refresh]=useState(0);
 const [data,setData]=useState<Trace>();
 const [failed,setFailed]=useState(false);
 const [busy,setBusy]=useState(true);
 const enabled=Boolean(order.shipmentId&&order.shipmentReference&&!order.carrierDeletedAt&&order.darbStatus!=='not_found');
 useEffect(()=>{
  if(!enabled)return;
  let disposed=false;
  async function load(){
   setBusy(true);setFailed(false);setData(undefined);
   try{
    const response=await api<Trace>('trackParcel',{id:order.id});
    if(!disposed)setData(response);
   }catch{if(!disposed)setFailed(true)}
   finally{if(!disposed)setBusy(false)}
  }
  void load();
  const timer=setInterval(()=>{if(!document.hidden&&!disposed)refresh(n=>n+1)},300000);
  return ()=>{disposed=true;clearInterval(timer)};
 },[enabled,order.id,order.shipmentReference,order.darbStatus,revision]);
 if(!enabled)return <><OrderMessages order={order}/><CarrierHistory order={order}/></>;
 const delayed=displayStage(order)==='postponed';
 const drift=Boolean(data?.status&&carrierStage(data.status)!==carrierStage(order.darbStatus));
 const messages=<OrderMessages order={order} trace={data} loading={busy||(!data&&!failed)} drift={drift}/>;
 const expected=Math.round(Math.max(0,orderTotal(order)-order.paid)*100)/100;
 const billed=data&&data.productCharge!=null&&['sender','receiver'].includes(data.paymentBy)?data.productCharge+(data.paymentBy==='receiver'?order.deliveryFee:0):null;
 const handler=data?.handler,marker=data?.marker;
 const done=['completed','delivered','returned','released','cancelled','canceled'].includes(data?.status||'');
 return <>{delayed&&messages}<section className="trace" aria-label="تتبّع الشحنة" aria-busy={busy}>
  <header><Truck size={19}/><strong>درب السبيل</strong><bdi>#{order.shipmentReference}</bdi><button type="button" disabled={busy} aria-label="تحديث التتبع" onClick={()=>refresh(n=>n+1)}><RefreshCw className={busy?'spin':''} size={17}/></button></header>
  {busy&&<p role="status">نتحقق من آخر حركة للشحنة…</p>}
  {failed&&<p role="alert">تعذّر جلب موقع الشحنة ورقم المسؤول. جرّب التحديث.</p>}
  {data&&<>
   {data.status&&carrierStage(data.status)!==carrierStage(order.darbStatus)&&<div role="alert" className="trace-drift">تغيّرت الحالة لدى درب السبيل. حدّث الطلب قبل نسخ الرسالة.<button disabled={busyAction} className="btn ghost" onClick={sync}>مزامنة الآن</button></div>}
   <div className="trace-route"><div><span>حالة الشحنة</span><strong>{carrierLabel(data.status)}</strong></div><div><span><MapPin size={13}/> الوجهة</span><strong>{order.city}</strong></div></div>
   {!done&&<div className="trace-payment">
    <span>الدفع الإلكتروني لدى الناقل · {data.cardEnabled?'مفعّل':'غير مؤكّد'}</span>
    {billed!==null&&<strong>المطلوب حسب إعدادات الشحنة · {money(billed)}</strong>}
    {data.paymentBy==='sender'&&<small>التوصيل على حساب المتجر لدى الناقل</small>}
    {billed!==null&&Math.abs(expected-billed)>0.005&&<b role="alert">المبلغ يختلف عن ركن. تواصل مع المندوب قبل التحصيل.</b>}
   </div>}
   <div className="trace-office"><Building2 size={17}/><div><span>{data.officeCurrent&&!done?'الفرع المسؤول':'آخر فرع مسجّل'}</span><strong>{data.office||'غير متوفر'}</strong></div></div>
   {marker&&<a className="trace-map" target="_blank" rel="noopener noreferrer" href={'https://www.google.com/maps/search/?api=1&query='+marker.lat+','+marker.lng}><Navigation size={16}/>{marker.label==='تم التسليم'?'موقع التسليم':'عرض نقطة الحركة'} على الخريطة · {stamp(marker.at)}</a>}
   <div className="trace-agent">{handler?<><div><span>{done?'آخر مسؤول عن الشحنة':handler.role}</span><strong>{handler.name||handler.role}</strong></div>
    {handler.phone?<div className="trace-call"><a href={'tel:'+handler.phone}><Phone size={16}/><bdi>{handler.phone}</bdi></a><CopyButton label="رقم مسؤول الشحنة" value={handler.phone} compact/></div>:<small>الرقم غير متاح</small>}</>:<small>لم يحدّد درب السبيل مسؤولًا للشحنة بعد.</small>}</div>
   {data.rows.length>0&&<details><summary><ChevronDown size={16}/> سجل الحركة <b>{data.rows.length}</b><time>{stamp(data.rows[0].at)}</time></summary>
   <ol>{data.rows.map((r,i)=><li key={i}><strong>{r.label}</strong><time>{stamp(r.at)}</time></li>)}</ol></details>}
  </>}
  {(failed||data&&!data.rows.length)&&<CarrierHistory order={order}/>}
 </section>{!delayed&&messages}</>
}
