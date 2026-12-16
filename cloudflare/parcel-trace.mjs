import { darb, exactShipment } from './core.mjs';
import { normalizeCarrierHistory } from './carrier-history.mjs';
import { localPhone } from '../shared/phone.mjs';

const text = value => typeof value==='string' ? value.trim().replace(/\s+/g,' ').slice(0,85) : '';
const number = value => {
  const candidate=localPhone(value).replace(/[\s()-]/g,'');
  return /^09[1-4]\d{7}$/.test(candidate) ? candidate : '';
};

export function parcelTrace(order, payload) {
  const record=exactShipment(payload,order.shipmentReference);
  if (!record || !order.shipmentId || record._id!==order.shipmentId || record.status==='deleted')
    throw Error('تعذر مطابقة الشحنة مع الطلب');
  const events=(Array.isArray(record.timeline)?record.timeline:[])
    .filter(row=>row && !row.isPrivate && Number.isFinite(Date.parse(row.timestamp)))
    .sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp));
  const rows=normalizeCarrierHistory(events);
  const handler=record.handler;
  const name=[text(handler?.fname),text(handler?.lname)].filter(Boolean).join(' ');
  const role=/مندوب|سائق/.test(name)?'مندوب التوصيل':/منسق/.test(name)?'منسّق الرحلات':'مسؤول الشحنة';
  // Timeline.phone may belong to the branch, not to the assigned handler.
  const phone=number(handler?.phone);
  const isCustomer=[order.phone,...(order.additionalPhones||[]),...(record.contacts||[]).map(c=>c?.phone)].some(p=>number(p)===phone);
  const office=text(record.handlerAccount?.name);
  const branch=events.find(row=>text(row.handlerAccount?.name));
  const point=events.find(e=>e.locationMarker && e.type!=='info' && e.type!=='referenced');
  const {lat,long}=point?.locationMarker||{};
  const marker=Number.isFinite(lat)&&Number.isFinite(long)&&Math.abs(lat)<=90&&Math.abs(long)<=180&&(lat||long)
    ? {lat,lng:long,at:new Date(point.timestamp).toISOString(),label:normalizeCarrierHistory([point])[0]?.label||'آخر نقطة مسجّلة'}:null;
  return {
    paymentBy:['receiver','sender','sales'].includes(record.paymentBy)?record.paymentBy:'',
    cardEnabled:record.allowCardPayment===true,
    productCharge:Array.isArray(record.products)&&record.products.length&&record.products.every(i=>typeof i.isChargeable==='boolean'&&Number.isFinite(i.amount)&&Number.isInteger(i.quantity))
      ? Number(record.products.reduce((sum,i)=>sum+(i.isChargeable?i.amount*i.quantity:0),0).toFixed(2)):null,
    status:text(record.status),office:office||text(branch?.handlerAccount?.name),
    officeCurrent:Boolean(office), marker, rows,
    handler:handler?._id && (name || phone) ? {name,role,phone:isCustomer||phone===number(record.handlerAccount?.phone)?'':phone}:null
  };
}

export async function trackParcel(order) {
  const ref=String(order?.shipmentReference||'');
  if(!order?.shipmentId||order.deletedAt||order.carrierDeletedAt||order.darbStatus==='not_found'||!/^[a-zA-Z0-9_-]{1,80}$/.test(ref))
    throw Error('لا توجد شحنة مرتبطة قابلة للتتبع');
  return parcelTrace(order, await darb('GET','/api/local/shipments/?reference='+encodeURIComponent(ref)));
}
