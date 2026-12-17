import {stageNames,carrierStage} from '../../shared/shipment-stage.mjs';
const labels=new Map(Object.entries({
 pending:'قيد التجهيز',processing:'قيد المعالجة',booked:'تم قبول الطلب',released:'تم الإفراج عنها',delayed:'مؤجل',postponed:'مؤجل',completed:'تم التسليم',delivered:'تم التسليم',returning:'راجعة في الطريق',return_in_transit:'راجعة في الطريق',returned:'مرتجع',cancelled:'ملغي',canceled:'ملغي',on_way:'في الطريق',out_for_delivery:'خرجت للتوصيل',delivery_failed:'تعذّر التوصيل',not_found:'غير موجودة',shipped:'تم الشحن',in_transit:'في النقل',rescheduled:'أعيدت الجدولة',dispatched:'أرسلت للتوصيل',with_driver:'مع السائق',undelivered:'لم تسلّم'
}));
export function carrierLabel(code){return labels.get(code)||stageNames[carrierStage(code)]||(code?'حالة أخرى':'بدون حالة');}
