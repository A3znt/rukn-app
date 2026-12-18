import {localPhone} from './phone.mjs';
import {carrierStage} from './shipment-stage.mjs';
// Suggestions are deliberately read-only. Carrier cancellation is not proof
// that a parcel is available or eligible to be redirected.
const text = (value) => typeof value === 'string' ? value.trim() : '';
const city = (value) => text(value).replace(/\s+/g, ' ').toLowerCase();
const time = (value) => { const ms = Date.parse(value); return Number.isFinite(ms) ? ms : Infinity; };

function basketKey(order) {
  const items = Array.isArray(order.items) && order.items.length ? order.items : [order];
  const quantities = new Map();
  for (const item of items) {
    const product = text(item.warehouseProductId);
    const variant = text(item.warehouseVariantId);
    // Do not assume free-text products or incomplete variant data match.
    if (!product || !variant || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return null;
    const key = JSON.stringify([product, variant]);
    const quantity = (quantities.get(key) || 0) + item.quantity;
    if (!Number.isSafeInteger(quantity)) return null;
    quantities.set(key, quantity);
  }
  return JSON.stringify([...quantities].sort(([left], [right]) => left.localeCompare(right)));
}

export function buildReplacementSuggestions(orders) {
  const pending = new Map();
  const linked=new Set(orders.filter(o=>!o.deletedAt).map(o=>o.replacementOfId).filter(Boolean));
  const cancelled = [];
  for (const order of orders) {
    if (order.deletedAt || order.carrierDeletedAt) continue;
    if (order.status === 'cancelled') {
      if (!linked.has(order.id)&&(!order.darbStatus || carrierStage(order.darbStatus)==='cancelled')) cancelled.push(order);
      continue;
    }
    const existingShipment = Boolean(text(order.shipmentReference));
    const pendingCarrier = order.status === 'confirmed' && order.darbStatus === 'pending' && existingShipment;
    const waitingToSend = order.status === 'attention' && order.readyToRetry === true &&
      !existingShipment && !order.shippingError && !order.shipmentId && !order.previousShipmentReference && !order.darbStatus;
    if ((!pendingCarrier && !waitingToSend)||order.paymentReview||order.replacementOfId||order.shippingError) continue;
    const key = basketKey(order);
    if (!key) continue;
    const group = pending.get(key) || [];
    group.push({ order, existingShipment });
    pending.set(key, group);
  }
  const suggestions = new Map();
  for (const source of cancelled) {
    const phones = new Set([source.phone,...(source.additionalPhones||[])].filter(Boolean).map(localPhone));
    const candidates = (pending.get(basketKey(source)) || [])
      .filter(({ order }) => order.id !== source.id &&
        ![order.phone,...(order.additionalPhones||[])].filter(Boolean).some(p=>phones.has(localPhone(p))) &&
        (!source.shipmentId||source.shipmentId!==order.shipmentId) &&
        (!source.shipmentReference || source.shipmentReference !== order.shipmentReference))
      .map(({ order, existingShipment }) => ({
        order,
        existingShipment,
        sameCity: Boolean(city(source.city)) && city(source.city) === city(order.city),
      }))
      .sort((left, right) => Number(left.existingShipment) - Number(right.existingShipment) ||
        Number(right.sameCity) - Number(left.sameCity) ||
        time(left.order.createdAt) - time(right.order.createdAt) || left.order.id.localeCompare(right.order.id));
    suggestions.set(source.id, candidates);
  }
  return suggestions;
}

export function singleCodeInquiry(source,target){
 const ref=String(source.shipmentReference||'').trim();
 if(!ref||source.status!=='cancelled'||carrierStage(source.darbStatus)!=='cancelled'||
    source.paid>0||source.paymentReview||source.commissionEarnedAt||source.commissionPaidAt||
    !city(source.city)||city(source.city)!==city(target.city)||
    !buildReplacementSuggestions([source,target]).get(source.id)?.some(m=>m.order.id===target.id&&!m.existingShipment))return '';
 return ['السلام عليكم، معاكم ركن للأثاث.',
   'الشحنة الملغاة رقم '+ref+' في '+text(source.city)+' عندنا لها مستلم آخر في نفس المدينة بنفس الأصناف والكميات.',
   'هل يمكن إعادة تفعيل نفس الطرد وتغيير المستلم والعنوان ومبلغ التحصيل مع الإبقاء على الكود نفسه دون إنشاء شحنة جديدة؟',
   'نرجو تأكيد الإمكانية أولًا، وعدم التسليم قبل اعتماد بيانات المستلم الجديد.'].join('\n');
}

export function redirectText(source,target){
 const ref=o=>String(o.shipmentReference||'').trim();
 const old=ref(source),next=ref(target);
 if(!old||!next||old===next||!city(source.city)||!city(target.city))return '';
 const same=city(source.city)===city(target.city);
 return ['السلام عليكم، معاكم فريق ركن للأثاث.',
   same?'نرجو إعادة توجيه الطرد الملغي لمستلم آخر داخل '+text(target.city)+'.':
   'نرجو نقل الطرد الملغي من '+text(source.city)+' إلى '+text(target.city)+' وإعادة توجيهه للمستلم الجديد.',
   'كود الشحنة الملغاة: '+old,
   'كود الشحنة الجديدة: '+next,
   'المنتجات والكميات متطابقة. يرجى اعتماد بيانات المستلم والعنوان والتحصيل من الشحنة الجديدة فقط، دون إنشاء شحنة إضافية.',
   same?'يرجى تأكيد التوجيه قبل التسليم.':'يرجى إبلاغنا بأي فرق في رسوم النقل قبل التنفيذ وتأكيد التوجيه.','شكرًا لكم.'].join('\n');
}

export async function verifyRedirectPair(source,target,orders,lookup){
 const match=buildReplacementSuggestions(orders).get(source.id)?.find(m=>m.order.id===target.id&&m.existingShipment);
 const message=redirectText(source,target);
 if(!match||!message||!source.shipmentId||!target.shipmentId||carrierStage(source.darbStatus)!=='cancelled')
   throw Error('لم تعد الشحنتان مؤهلتين للمطابقة. حدّث الطلبات.');
 const [old,next]=await Promise.all([lookup(source),lookup(target)]);
 for(const [record,order] of [[old,source],[next,target]]){
  if(!record||record._id!==order.shipmentId||String(record.reference)!==String(order.shipmentReference)||
    city(record.to?.city)!==city(order.city))throw Error('تغيّر الكود أو المدينة. زامن الطلبين قبل المتابعة.');
 }
 if(carrierStage(old.status)!=='cancelled'||next.status!=='pending')throw Error('تغيّرت حالة الشحنة لدى درب السبيل. زامن الطلبين قبل المتابعة.');
 return {message};
}
