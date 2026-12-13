import { useState } from 'react';
import { money, type FinanceSummary } from './api';

export default function FinanceFlow({ finance }: { finance:FinanceSummary }) {
  const [visible,setVisible]=useState<'delivered' | 'pending' | 'all'>('all');
  const total=finance.deliveredOrders+finance.pendingOrders;
  const pct=total ? finance.deliveredOrders/total*100 : 0;
  return <section className="rhythm-finance-flow" aria-label="رسم توزيع الطلبات">
    <div className="rhythm-finance-head"><div><h3>توزيع الطلبات</h3><small>الطلبات النشطة حسب التسليم، مش حسب التحصيل.</small></div>
      <div role="group" aria-label="عرض الفئة">
        <button type="button" aria-pressed={visible==='all'} onClick={()=>setVisible('all')}>الكل</button>
        <button type="button" aria-pressed={visible==='delivered'} onClick={()=>setVisible('delivered')}>مسلّمة</button>
        <button type="button" aria-pressed={visible==='pending'} onClick={()=>setVisible('pending')}>غير مسلّمة</button>
      </div></div>
    <svg className="finance-ratio" aria-hidden="true" width="100%" height="14" viewBox="0 0 100 10" preserveAspectRatio="none">
     <rect width="100" height="10" fill="#ede4d8"/>
     <rect x={100-pct} width={pct} height="10" fill="#60775e" opacity={visible==='pending'?.24:1}/>
     <rect width={total?100-pct:0} height="10" fill="#b27a48" opacity={visible==='delivered'?.24:1}/>
    </svg>
    <div className="rhythm-finance-legend" aria-live="polite">
      {visible!=='pending' && <span><i /> مسلّمة: <b>{finance.deliveredOrders}</b> · {money(finance.deliveredGross)}</span>}
      {visible!=='delivered' && <span><i className="is-pending" /> غير مسلّمة: <b>{finance.pendingOrders}</b> · {money(finance.pendingGross)}</span>}
    </div>
  </section>;
}
