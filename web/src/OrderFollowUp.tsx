import { ArrowDown, ClipboardList } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AgentSummary, Order } from './api';
import { orderAssignee, orderFollowUp, type FollowUpSection } from './order-follow-up.mjs';
import './order-follow-up.css';

const headings: Record<FollowUpSection, { id: string; label: string }> = {
  shipping: { id: 'detail-shipping-title', label: 'عرض تفاصيل الشحنة' },
  collection: { id: 'detail-collection-title', label: 'عرض التحصيل المسجّل' },
  retry: { id: 'detail-retry-title', label: 'فتح مراجعة الشحنة' },
};
const updatedFormat = new Intl.DateTimeFormat('ar-LY', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Tripoli',
});

export default function OrderFollowUp({ order, agents, status }: {
  order: Order;
  agents: AgentSummary[];
  status: ReactNode;
}) {
  const followUp = orderFollowUp(order);
  const destination = followUp.section ? headings[followUp.section] : null;
  const updated = Date.parse(order.updatedAt);
  return <section className="order-follow-up" aria-labelledby="order-follow-up-title">
    <div className="order-follow-up-heading">
      <h3 id="order-follow-up-title"><ClipboardList size={19} aria-hidden="true" />متابعة الطلبية</h3>
      {status}
    </div>
    <dl>
      <div><dt>المسؤولة عن الطلبية</dt><dd>{orderAssignee(order, agents)}</dd></div>
      <div><dt>آخر تحديث في ركن</dt><dd>{Number.isFinite(updated)
        ? <time dateTime={new Date(updated).toISOString()}>{updatedFormat.format(updated)}</time>
        : 'غير متوفر'}</dd></div>
      <div className="order-follow-up-next"><dt>الخطوة الجاية</dt><dd>{followUp.next}</dd></div>
    </dl>
    {destination && <button type="button" className="btn ghost order-follow-up-jump" onClick={() => {
      const target = document.getElementById(destination.id);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }}><ArrowDown size={16} aria-hidden="true" />{destination.label}</button>}
  </section>;
}
