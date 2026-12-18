import {stageOf} from '../../shared/shipment-stage.mjs';
import {needsPacking} from '../../shared/inventory.mjs';
import { orderNumber, orderTotal, type Order, type OrderStatus } from './api';
import { localPhone } from '../../shared/phone.mjs';

export type DisplayStage=OrderStatus|'booked'|'released'|'returning';
export function displayStage(order: Pick<Order,'status'> & Partial<Pick<Order,'darbStatus'>>):DisplayStage {
  return stageOf(order);
}

export function dashboardMetrics(orders: readonly Order[]) {
  const active = orders.filter((order) => !['cancelled','returned','returning','released','attention','creating'].includes(displayStage(order)) && !['cancelled','returned'].includes(order.status));
  const revenue = active.reduce((sum, order) => sum + orderTotal(order), 0);
  const paid = active.reduce((sum, order) => sum + order.paid, 0);
  return {
    total: orders.length,
    active: orders.filter(inProgress).length,
    onWay: orders.filter((order) => displayStage(order) === 'on_way').length,
    revenue,
    paid,
    due: Math.max(0, revenue - paid),
    attention: orders.filter((order) => ['attention', 'delivery_failed'].includes(order.status)).length,
  };
}

export const blankScope = {from:'',to:'',task:'',payment:'',carrier:'',city:'', agent:'', days:0, active:false, source:''};
export function inProgress(order: Pick<Order,'status'> & Partial<Pick<Order,'darbStatus'>>) {
  return !['delivered','cancelled','returned','released','returning'].includes(displayStage(order));
}
export function narrowOrders(orders: Order[], scope: typeof blankScope, now=Date.now()) {
  // Use Tripoli calendar days even on phones configured for another time zone.
  const day = 86400000, shift = 7200000;
  const end = (Math.floor((now+shift)/day)+1)*day-shift;
  const from=scope.from?Date.parse(scope.from+'T00:00:00+02:00'):-Infinity;
  const to=scope.to?Date.parse(scope.to+'T00:00:00+02:00')+day:Infinity;
  return orders.filter(o => (!scope.task||taskMatches(o,scope.task,now)) &&
    (!scope.payment||o.paymentMethod===scope.payment) &&
    (!scope.from||Date.parse(o.createdAt)>=from) && (!scope.to||Date.parse(o.createdAt)<to) &&
    (!scope.active || inProgress(o)) &&
    (!scope.carrier || o.darbStatus===scope.carrier) &&
    (!scope.city || o.city===scope.city) &&
    (!scope.agent || (o.agentId || 'none')===scope.agent) &&
    (!scope.source || o.source===scope.source) &&
    (!scope.days || (Date.parse(o.createdAt)>=end-scope.days*day && Date.parse(o.createdAt)<end)));
}
export function taskMatches(o:Order,key:string,now=Date.now()){
 switch(key){
  case 'packing':return needsPacking(o);
  case 'sms':return [o.confirmationSms,o.onWaySms,o.postponementSms].some(x=>x==='failed'||x==='unknown');
  case 'balance':return displayStage(o)==='delivered'&&orderTotal(o)-o.paid>0.0005;
  case 'due':return ['postponed','delivery_failed'].includes(displayStage(o))&&Boolean(o.followUp?.at)&&Date.parse(o.followUp!.at+'+02:00')<=now;
  default:return false;
 }
}

export function codeList(input:string){
 const parts=normalize(input).trim().toUpperCase().split(/[\s,،;؛]+/).filter(Boolean).map(s=>s.replace(/^#/,''));
 return parts.length>1&&parts.every(p=>/^(?:[A-Z]{2}\d{3}|\d{4,14})$/.test(p))?[...new Set(parts)]:[];
}
export function rowCodes(o:Order){return [orderNumber(o),o.shipmentReference].filter(Boolean).map(c=>String(c).toUpperCase())}
function normalize(s:string) {
  return s.toLowerCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16))
    .replace(/[أإآ]/g,'ا').replace(/[\u0640\u064B-\u065F\u200e\u200f]/g,'');
}
export function filterOrders(orders: readonly Order[], status: 'all' | OrderStatus, query: string): Order[] {
  const codes=new Set(codeList(query));
  const needle = normalize(query.trim());
  const phone = /^[+()0-9\s-]+$/.test(needle) ? needle.replace(/\D/g,'') : '';
  const terms=needle.split(/\s+/);
  return orders.filter((order) => {
    if (status !== 'all' && displayStage(order) !== status) return false;
    if (codes.size) return rowCodes(order).some(c=>codes.has(c));
    if (!needle) return true;
    const searchable = [
      orderNumber(order), order.customer, order.phone, localPhone(order.phone), ...(order.additionalPhones || []).flatMap((phone) => [phone, localPhone(phone)]), order.product, order.sku,
      ...(order.items || []).flatMap((item) => [item.product, item.sku]),
      order.city, order.area, order.address, order.shipmentReference, order.previousShipmentReference,
      order.agentName, order.createdByName,
    ];
    const text=normalize(searchable.filter(Boolean).join(' '));
    if (phone.length>=5) return text.includes(needle) || searchable.some(value => value && normalize(value).includes(phone));
    return terms.every(term=>text.includes(term));
  });
}

export interface DayActivity { label: string; count: number; date:string }

/**
 * Return the previous seven local calendar days, including today.
 * Counts only orders actually present in the signed-in user's bootstrap data.
 */
export function weeklyOrderActivity(orders: readonly Pick<Order, 'createdAt'>[], now = new Date()): DayActivity[] {
  const day=86400000, shift=7200000;
  const midnight=Math.floor((now.getTime()+shift)/day)*day-shift;
  const formatter = new Intl.DateTimeFormat('ar-LY', {day:'numeric',month:'short',timeZone:'Africa/Tripoli'});
  return Array.from({ length: 7 }, (_,index)=>{
    const from=midnight-(6-index)*day, to=from+day;
    return {
      label: formatter.format(from),
      date:new Date(from+shift).toISOString().slice(0,10),
      count: orders.reduce((total, order) => {
        const created = Date.parse(order.createdAt);
        return total + (Number.isFinite(created) && created >= from && created < to ? 1 : 0);
      }, 0),
    };
  });
}

export type OrderSort = 'city' | 'newest' | 'oldest' | 'highest_total' | 'lowest_total';

export function sortOrders(orders: readonly Order[], sort: OrderSort): Order[] {
  const rows = [...orders];
  const date = (order: Order) => {
    const value = Date.parse(order.createdAt);
    return Number.isFinite(value) ? value : 0;
  };
  switch (sort) {
    case 'city': return rows.sort((a,b)=>(a.city||'').localeCompare(b.city||'','ar') || (a.area||'').localeCompare(b.area||'','ar') || date(a)-date(b));
    case 'oldest': return rows.sort((a, b) => date(a) - date(b));
    case 'highest_total': return rows.sort((a, b) => orderTotal(b) - orderTotal(a));
    case 'lowest_total': return rows.sort((a, b) => orderTotal(a) - orderTotal(b));
    default: return rows.sort((a, b) => date(b) - date(a));
  }
}
