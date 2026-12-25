import { signalCarrierChange } from './carrier-sync-state.mjs';
import { ordersStore } from './runtime.mjs';
import { validateOrder, readOrder } from './core.mjs';
import { tripoliClock } from './daily-review.mjs';
import { createAdminNotification, createRecipientNotification } from './notifications.mjs';

const prefix = 'reservations/';
const canSee = (row, actor) => actor.role === 'admin' || row.owner === actor.id || row.order.agentId === actor.id;
const stale = 'تغيّر الحجز، حدّث القائمة قبل المتابعة.';
function key(id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('معرّف الحجز غير صالح.');
  return prefix+id;
}
export function checkDate(date, today) {
  if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10)!==date || date<today) throw Error('اختر تاريخ اليوم أو تاريخًا لاحقًا.');
}
export async function reservations(actor) {
  const rows=await ordersStore().listValues({prefix});
  return rows.map(r=>r.value).filter(r=>r.state==='held' && canSee(r,actor)).sort((a,b)=>a.date.localeCompare(b.date));
}
async function write(id, row, etag, previous) {
  const result=await ordersStore().setJSON(key(id),row,etag?{onlyIfMatch:etag}:{onlyIfNew:true});
  if (!result.modified) throw Error(stale);
  if(row.state!=='sending') {
    const visible=row.order?row:previous;
    await signalCarrierChange({agentId:visible?.order?.agentId,createdById:visible?.owner}).catch(()=>{});
    if(previous?.order?.agentId && previous.order.agentId!==visible?.order?.agentId) await signalCarrierChange(previous.order).catch(()=>{});
  }
}
async function current(id, actor, version) {
  const entry=await ordersStore().getWithMetadata(key(id));
  if (!entry || entry.data.state!=='held' || !canSee(entry.data,actor) || entry.data.version!==version) throw Error(stale);
  return entry;
}
export async function saveReservation(input,actor,agentId) {
  const {order,date,version}=input;
  checkDate(date,tripoliClock().date);
  key(order.id);
  const prev=version?await current(order.id,actor,version):null;
  if (order.replacementOfId || await readOrder(order.id)) throw Error('توجد طلبية بهذا المعرّف.');
  const clean=validateOrder(order);
  if (clean.paid) throw Error('سجّل الدفعة عند تحويل الحجز إلى طلب.');
  if (!clean.items.every(i=>i.product && i.warehouseProductId && i.warehouseVariantId) || !order.serviceId) throw Error('اختر المنتجات وخدمة التوصيل.');
  const row={state:'held', version:crypto.randomUUID(),date,manager:prev?.data.manager??!!actor.manager,username:prev?.data.username||actor.username,role:prev?.data.role||actor.role,owner:prev?.data.owner||actor.id,
    name:prev?.data.name||actor.name,order:{...clean,id:order.id,agentId,serviceId:String(order.serviceId),
      warehouseProductId:clean.items[0].warehouseProductId,warehouseVariantId:clean.items[0].warehouseVariantId}};
  await write(order.id,row,prev?.etag,prev?.data);
  return true;
}
export async function cancelReservation(input,actor) {
  const entry=await current(input.id,actor,input.version);
  await write(input.id,{state:'cancelled',by:actor.id,at:Date.now()},entry.etag,entry.data);
  return true;
}
export async function releaseReservation(input,actor,create) {
  const id=input.order.id;
  const {data,etag}=await current(id,actor,input.version);
  if(data.date>tripoliClock().date || input.order.replacementOfId) throw Error('لم يحن موعد الحجز. عدّل التاريخ أولًا.');
  await write(id,{...data,state:'sending',since:Date.now()},etag);
  try {
    return await create({manager:data.manager,username:data.username,role:data.role,id:data.owner,name:data.name});
  } finally {
    // The order record is inserted before any carrier write. Never issue a second shipment.
    await reconcile(id);
  }
}
async function reconcile(id) {
  const entry=await ordersStore().getWithMetadata(key(id));
  if(entry?.data.state!=='sending') return;
  await write(id,await readOrder(id)?{state:'released',at:Date.now(),date:entry.data.date}:{...entry.data,state:'held'},entry.etag,entry.data);
}
export async function remindReservations() {
  const {date,hour}=tripoliClock();
  for(const {value:r} of await ordersStore().listValues({prefix})) {
    if(r.state==='sending' && Date.now()-r.since>600000) await reconcile(r.order.id);
    if(r.state!=='held'||r.reminded||r.date>date||hour<9||hour>=21)continue;
    const entry=await ordersStore().getWithMetadata(key(r.order.id));
    if(entry?.data.version!==r.version||entry.data.state!=='held')continue;
    const notice={kind:'order_attention',title:'حان موعد مراجعة الحجز',body:r.order.customer+' · '+r.order.city+' · الطلبات ← الحجوزات'};
    const tag='reservation:'+r.order.id+':'+r.date;
    await createAdminNotification(tag,notice);
    for(const id of new Set([r.owner,r.order.agentId])) if(id&&id!=='admin')await createRecipientNotification(id,tag,notice);
    await write(r.order.id,{...r,reminded:true},entry.etag);
  }
}
