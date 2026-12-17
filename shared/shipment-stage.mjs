const groups={
 confirmed:['pending'],
 booked:['booked'],
 processing:['processing'],
 on_way:['on_way','on_the_way','in_transit','out_for_delivery','with_driver','dispatched','shipped','في_الطريق','قيد_التوصيل','قيد_التسليم','خرج_للتوصيل','خرجت_للتوصيل','جاري_التوصيل'],
 postponed:['delayed','postponed','deferred','rescheduled','مؤجل','مؤجلة','تم_التأجيل'],
 delivery_failed:['failed','undelivered','delivery_failed','attempt_failed','تعذر','تعذر_التسليم','فشل_التوصيل'],
 delivered:['completed','delivered','تم_التسليم'],
 returning:['returning','return_in_transit','راجعة_في_الطريق','راجع_في_الطريق'],
 returned:['returned','return','مرتجع','راجعة','راجع'],
 cancelled:['cancelled','canceled','ملغي','ملغية','تم_الإلغاء'],
 released:['released'],attention:['not_found','deleted']
};
const byCode=new Map(Object.entries(groups).flatMap(([stage,values])=>values.map(value=>[value,stage])));
export function carrierStage(raw){
 const code=String(raw||'').trim().replace(/([a-z])([A-Z])/g,'$1_$2').toLowerCase().replace(/[\s-]+/g,'_');
 return byCode.get(code);
}
export function stageOf(o){
 if(o.carrierDeletedAt||o.deletedAt)return 'attention';
 if(o.status==='creating'||o.status==='attention')return o.status;
 return o.darbStatus?carrierStage(o.darbStatus)||'attention':o.status;
}
export const stageNames={
 creating:'جاري إنشاء الشحنة',confirmed:'قيد التجهيز',booked:'تم قبول الطلب',processing:'قيد المعالجة',
 on_way:'في الطريق',postponed:'مؤجل',delivery_failed:'تعذّر التوصيل',delivered:'تم التسليم',
 returning:'راجعة في الطريق',returned:'مرتجع',cancelled:'ملغي',released:'تم الإفراج عنها',attention:'يحتاج مراجعة'
};
