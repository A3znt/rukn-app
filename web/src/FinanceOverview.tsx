import { AlertCircle, CreditCard, PackageCheck, Truck } from 'lucide-react';
import FinanceFlow from './FinanceFlow';
import { money, type FinanceSummary } from './api';

type Props = { finance: FinanceSummary; paidThenReturned: number };

export default function FinanceOverview({ finance, paidThenReturned }: Props) {
  return <section className="panel finance-overview" aria-labelledby="finance-heading">
    <div className="panel-head"><div><span className="overline">المالية</span><h2 id="finance-heading">ملخص المتجر</h2></div></div>
    <FinanceFlow finance={finance} />
    <div className="finance-spotlight">
      <div><PackageCheck size={20} /><span>طلبات مسلّمة</span><strong>{finance.deliveredOrders}</strong><small>بقيمة {money(finance.deliveredGross)}</small></div>
      <div><CreditCard size={20} /><span>متبقٍ من الطلبات المسلّمة</span><strong>{money(finance.deliveredOutstanding)}</strong><small>يحتاج مطابقة مع تحصيل درب السبيل</small></div>
      <div><Truck size={20} /><span>طلبات لم تُسلّم بعد</span><strong>{finance.pendingOrders}</strong><small>قيمتها {money(finance.pendingGross)}</small></div>
    </div>
    <div className="finance-grid">
      <div><small>قيمة الطلبات النشطة</small><strong>{money(finance.activeGross)}</strong></div>
      <div><small>المحصّل المسجل في ركن</small><strong>{money(finance.collected)}</strong></div>
      <div><small>متبقٍ من الطلبات غير المسلّمة</small><strong>{money(finance.pendingOutstanding)}</strong></div>
      <div><small>توصيل محمّل على الطلبات</small><strong>{money(finance.deliveryCharged)}</strong></div>
      <div><small>إعادة إرسال الشحنات</small><strong>{finance.resentShipments}</strong><small>ضمن نفس الطلب، بلا احتساب طلب أو عمولة إضافية</small></div>
      <div><small>تكلفة رسائل رِسالة المسجلة</small><strong>{money(finance.smsCost)}</strong></div>
      <div><small>تحصيل في طلبات ملغية أو راجعة</small><strong>{money(finance.returnedCollected)}</strong></div>
      <div><small>عمولات صُرفت لطلبات تغيّرت حالتها</small><strong>{money(paidThenReturned)}</strong></div>
    </div>
    {(finance.returnedCollected > 0 || paidThenReturned > 0) && <p className="finance-attention"><AlertCircle size={17} /> راجع التحصيل والعمولات في الطلبات التي تغيّرت حالتها بعد التسجيل.</p>}
    <p>هذه مبالغ الطلبات وسجلات ركن، وليست رصيدك الفعلي أو كشف التسوية لدى درب السبيل.</p>
  </section>;
}
