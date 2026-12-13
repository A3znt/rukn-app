import { orderNumber, orderTotal, type Order, type OrderStatus } from './api';
import { localPhone } from '../../shared/phone.mjs';

export type DisplayStage=OrderStatus|'booked'|'released'|'returning';
export function displayStage(order: Pick<Order,'status'> & Partial<Pick<Order,'darbStatus'>>):DisplayStage {
  if (order.status==='attention'||order.status==='creating') return order.status;
  const code=order.darbStatus;
  if(code==='return_in_transit') return 'returning';
  return code==='released'||code==='returning'||code==='booked'?code:order.status;
}

export function dashboardMetrics(orders: readonly Order[]) {
  const active = orders.filter((order) => !['cancelled', 'returned'].includes(order.status));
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

export const blankScope = {carrier:'',city:'', agent:'', days:0, active:false, source:''};
export function inProgress(order: Pick<Order,'status'> & Partial<Pick<Order,'darbStatus'>>) {
  return !['delivered','cancelled','returned','released','returning'].includes(displayStage(order));
}
export function narrowOrders(orders: Order[], scope: typeof blankScope, now=Date.now()) {
  // Use Tripoli calendar days even on phones configured for another time zone.
  const day = 86400000, shift = 7200000;
  const end = (Math.floor((now+shift)/day)+1)*day-shift;
  return orders.filter(o => (!scope.active || inProgress(o)) &&
    (!scope.carrier || o.darbStatus===scope.carrier) &&
    (!scope.city || o.city===scope.city) &&
    (!scope.agent || (o.agentId || 'none')===scope.agent) &&
    (!scope.source || o.source===scope.source) &&
    (!scope.days || (Date.parse(o.createdAt)>=end-scope.days*day && Date.parse(o.createdAt)<end)));
}
function normalize(s:string) {
  return s.toLowerCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16))
    .replace(/[أإآ]/g,'ا').replace(/[\u0640\u064B-\u065F\u200e\u200f]/g,'');
}
export function filterOrders(orders: readonly Order[], status: 'all' | OrderStatus, query: string): Order[] {
  const needle = normalize(query.trim());
  const phone = /^[+()0-9\s-]+$/.test(needle) ? needle.replace(/\D/g,'') : '';
  const terms=needle.split(/\s+/);
  return orders.filter((order) => {
    if (status !== 'all' && displayStage(order) !== status) return false;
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

export interface DayActivity { label: string; count: number }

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
