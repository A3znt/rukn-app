import { orderNumber, orderTotal, type Order } from './api';
import type { ReplacementSuggestion } from './replacement-orders.mjs';

const dinar = new Intl.NumberFormat('ar-LY', { style: 'currency', currency: 'LYD', maximumFractionDigits: 2 });

export default function ReplacementSuggestions({ suggestions, onOpen }: {
  suggestions: ReplacementSuggestion[];
  onOpen: (order: Order) => void;
}) {
  return <section className="detail-section" aria-label="اقتراحات بديلة">
    <h3>اقتراحات من الطلبيات المنتظرة</h3>
    <p>مطابقة لنفس الأصناف والمتغيرات والكميات. راجع الطلب ومكان الشحنة قبل أي تبديل. هذه القائمة لا تحجز مخزونًا ولا تغيّر بيانات الشحن.</p>
    {!suggestions.length ? <p>ما لقيناش طلبية منتظرة مطابقة.</p> :
      <ul className="action-queue-list">
        {suggestions.map(({ order, existingShipment, sameCity }) => <li className="action-queue-row" key={order.id}>
          <div>
            <h4><bdi>{orderNumber(order)}</bdi> · {order.city || 'مدينة غير مسجلة'}</h4>
            <p>{sameCity ? 'نفس المدينة · ' : ''}{existingShipment ? 'لها شحنة معلّقة بالفعل، لا تنشئ شحنة ثانية' : 'ما زالت بدون شحنة'}</p>
            <p>الإجمالي: {dinar.format(orderTotal(order))} · المتبقي: {dinar.format(Math.max(0, orderTotal(order) - order.paid))}</p>
          </div>
          <button type="button" className="btn ghost" onClick={() => onOpen(order)}>راجع الطلب <bdi>{orderNumber(order)}</bdi></button>
        </li>)}
      </ul>}
    <small>إعادة التوجيه غير مفعّلة من ركن؛ لازم تتأكد من إمكانية تبديل المستلم عند درب السبيل وتوافق على الطلب البديل قبل أي إجراء.</small>
  </section>;
}
