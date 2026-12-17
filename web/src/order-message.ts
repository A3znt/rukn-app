import {orderNumber,orderTotal,type Order} from './api';
import {displayStage} from './order-view';
import {stageNames} from '../../shared/shipment-stage.mjs';
const line:Record<ReturnType<typeof displayStage>,string>={
 creating:'استلمنا طلبك وجاري تسجيل الشحنة. نبلغك فور تأكيدها.',
 confirmed:'تم تأكيد طلبك وهو قيد التجهيز.',
 booked:'قبلت شركة التوصيل طلبك. نبلغك عند خروجه للتوصيل.',
 processing:'طلبك قيد المعالجة لدى درب السبيل. الرجاء إبقاء هاتفك متاحًا.',
 on_way:'طلبك في الطريق إليك. يرجى إبقاء هاتفك متاحًا لاستقبال اتصال المندوب.',
 postponed:'تأجّل توصيل طلبك. متى يناسبك الاستلام؟ يرجى تأكيد العنوان ورقم التواصل.',
 delivery_failed:'تعذّر توصيل طلبك. يرجى تأكيد العنوان ورقم التواصل والوقت المناسب لإعادة المحاولة.',
 returning:'الشحنة في طريق الرجوع. لو ما زلت ترغب في الطلب، تواصل معنا لمراجعة الخيارات المتاحة.',
 returned:'سجّلت شركة التوصيل رجوع الشحنة. لو ترغب في طلب جديد، يسعدنا مساعدتك.',
 cancelled:'أُلغي طلبك. إذا لم تطلب الإلغاء، يرجى التواصل معنا لمراجعته.',
 delivered:'تم تسليم طلبك حسب سجل درب السبيل. كيف كانت تجربتك؟ لو عندك أي ملاحظة يسعدنا تواصلك.',
 released:'نراجع آخر تحديث للشحنة مع درب السبيل وسنوافيك بالتفاصيل.',
 attention:'نراجع بيانات طلبك حاليًا وسنوافيك بالتحديث.'
};
const price=(value:number)=>Number(value.toFixed(2))+' د.ل';
export type ContactTrace={status:string;handler:{role:string;phone:string}|null};
export function driverPhone(trace?:ContactTrace){
 const h=trace?.handler;
 return h?.role==='مندوب التوصيل'&&/^09[1-4]\d{7}$/.test(h.phone)?h.phone:'';
}
export function messageFor(o:Order,kind:'status'|'address'|'team'='status',trace?:ContactTrace){
 const stage=displayStage(o);
 const codes=['طلب ركن '+orderNumber(o),o.shipmentReference&&!o.carrierDeletedAt?'درب السبيل '+o.shipmentReference:''].filter(Boolean).join(' · ');
 const place=[...new Set([o.city,o.area,o.address].filter(Boolean))].join('، ');
 const total=orderTotal(o),due=Math.max(0,total-o.paid);
 const items=(o.items?.length?o.items:[o]).map(i=>(i.sku&&i.product.endsWith(' - '+i.sku)?i.product.slice(0,-i.sku.length-3):i.product)+' × '+i.quantity).join('، ');
 const active=['confirmed','booked','processing','on_way','postponed','delivery_failed'].includes(stage);
 if(kind==='team')return [codes,stageNames[stage]+' · '+o.city,items,'المتابعة مع '+(o.agentName||o.createdByName||'الإدارة'),
  active&&!o.paymentReview?'المتبقي في ركن '+price(due):'',o.paymentReview?'يلزم مطابقة التحصيل مع المندوب':'',
  ['postponed','delivery_failed','cancelled','returned'].includes(stage)&&o.carrierReason?'السبب المسجّل: '+o.carrierReason:''].filter(Boolean).join('\n');
 if(stage==='postponed'&&kind==='status'){
  const phone=driverPhone(trace);
  return ['السلام عليكم '+o.customer+'، معاك ركن للأثاث.',codes,
   'تأجّل توصيل طلبك'+(o.city?' في '+o.city:'')+'.',
   o.paymentReview?'جاري مطابقة الدفعة مع شركة التوصيل.':'الإجمالي شامل التوصيل: '+price(total)+(due?' · المتبقي: '+price(due):' · تم سداد كامل المبلغ.'),
   phone?'للتنسيق مع مندوب التوصيل اتصل على '+phone+'.':'',
   'شن الوقت المناسب لاستلام طلبك؟ ردّ علينا بالموعد وأكّد لنا العنوان، ولو تواصلت مع المندوب بلّغنا بالنتيجة.',
   'شكرًا لتعاونك معنا.'].filter(Boolean).join('\n');
 }
 return ['السلام عليكم '+o.customer+'، معاك ركن للأثاث.',codes,'',
 kind==='address'?'يرجى تأكيد عنوان التوصيل وأقرب نقطة دالة ووقت الاستلام المناسب.':line[stage],
 kind==='address'||active?'العنوان: '+place:'',
 kind==='status'&&active?items:'',
 kind==='status'&&active?'الإجمالي شامل التوصيل: '+price(total):'',
 kind==='status'&&active&&(o.paymentReview?'جاري مطابقة الدفعة مع شركة التوصيل.':o.paid>0?due>0?'المدفوع: '+price(o.paid)+' · المتبقي: '+price(due):'تم سداد كامل المبلغ شامل التوصيل.':''),
 '', 'شكرًا لثقتك في ركن.'].filter(Boolean).join('\n');
}
