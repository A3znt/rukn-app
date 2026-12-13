import { canCorrectShipment } from '../../shared/shipment-recovery.mjs';

const active = {
  creating: ['انتظر نتيجة إنشاء الشحنة قبل أي محاولة جديدة.', null],
  confirmed: ['جهّز الطلبية وتابع تسليمها لشركة التوصيل.', 'shipping'],
  processing: ['راجع تفاصيل الشحنة لمعرفة آخر خطوة عند درب السبيل.', 'shipping'],
  on_way: ['تابع الشحنة إلى أن يتأكد الاستلام.', 'shipping'],
  postponed: ['راجع سبب التأجيل وحدّد موعد المتابعة.', 'shipping'],
  delivery_failed: ['راجع سبب تعذّر التوصيل قبل تحديد موعد جديد أو إلغاء الطلب.', 'shipping'],
  delivered: ['راجع المبلغ المسجّل في ركن. التسليم بروحه مش إثبات إن الفلوس وصلتك.', 'collection'],
  returned: ['راجع سبب الرجوع وتأكد إن القطعة رجعت قبل ما تعتبرها متاحة للبيع.', 'shipping'],
  cancelled: ['راجع سبب الإلغاء عند الحاجة.', 'shipping'],
};

export function orderFollowUp(order) {
  if (order.carrierDeletedAt) {
    return { next: 'الشحنة محذوفة من درب السبيل. راجع السجل قبل أي إجراء.', section: 'shipping' };
  }
  if (order.darbStatus === 'not_found') {
    return { next: 'حالة الشحنة بانتظار التحقق. لا تعاود الإرسال قبل تأكيدها.', section: 'shipping' };
  }
  if(order.darbStatus==='released') return {next:'راجع سجل الإفراج لدى درب السبيل قبل أي إجراء.',section:'shipping'};
  if(order.darbStatus==='returning') return {next:'انتظر تأكيد رجوع الشحنة من درب السبيل.',section:'shipping'};
  if (order.status === 'attention') {
    if (canCorrectShipment(order)) {
      return {
        next: order.readyToRetry && !order.shippingError
          ? 'راجع البيانات المحفوظة قبل إعادة إرسال نفس الطلبية.'
          : 'صحّح بيانات الشحنة قبل إعادة محاولة الإرسال.',
        section: 'retry',
      };
    }
    return { next: 'راجع تفاصيل الشحنة في درب السبيل قبل أي إعادة إرسال.', section: 'shipping' };
  }
  const [next, section] = Object.hasOwn(active, order.status) ? active[order.status] : ['راجع تفاصيل الطلبية.', null];
  if (['processing', 'on_way', 'postponed', 'delivery_failed'].includes(order.status) && !order.shipmentReference) {
    return { next: 'رقم التتبع مش مسجّل في ركن. راجع بيانات الشحنة قبل أي إجراء.', section: 'shipping' };
  }
  return { next, section };
}

export function orderAssignee(order, agents = []) {
  if (!order.agentId) return 'غير مسندة';
  return agents.find((agent) => agent.id === order.agentId)?.name || order.agentName || 'الاسم غير متوفر';
}
