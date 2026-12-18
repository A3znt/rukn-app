import {createContext, useContext, useState} from 'react';
import {ChevronDown, CreditCard, History, Landmark, Undo2} from 'lucide-react';
import {displayStage} from './order-view';
import {money, orderNumber, orderTotal, type Order, type Settings} from './api';
import CopyButton from './CopyButton';
import './payments.css';
import './payment-details.css';

export const electronic = 'الدفع الإلكتروني';
type Account = NonNullable<Settings['transfer']>;
export const BankContext = createContext<Settings['transfer']>(null);
const fields = [
  ['bank', 'المصرف', 44], ['branch', 'الفرع', 40], ['holder', 'اسم المستفيد', 55],
  ['number', 'رقم الحساب', 40], ['iban', 'IBAN (اختياري)', 34],
] as const;
const blank: Account = {bank: '', branch: '', holder: '', number: '', iban: ''};

export function BankEditor({value, change}: {value: Settings['transfer']; change: (v: Account) => void}) {
  return <section className="bank-editor">
    <h3><Landmark size={18}/> حساب حوالات ركن</h3>
    <p>هذه البيانات تظهر للفريق وتُرسل للمندوب في ملاحظات الشحنات الجديدة والمعدّلة. أدخل حساب المتجر المخصص لاستقبال الحوالات.</p>
    {fields.map(([key, label, max]) => <label key={key}>{label}
      <input dir={key === 'number' || key === 'iban' ? 'ltr' : 'rtl'} maxLength={max} value={value?.[key] || ''}
        onChange={e => change({...blank, ...value, [key]: e.target.value})}/>
    </label>)}
  </section>;
}

export function TransferCard({order, due}: {order?: Order; due?: number}) {
  const bank = useContext(BankContext);
  const rows = fields.filter(([key]) => bank?.[key]);
  const details = bank ? rows.map(([key, label]) => (key === 'iban' ? 'IBAN' : label) + ' · ' + bank[key]).join('\n') : '';
  const message = [
    'ركن | ' + electronic, order ? 'الطلب ' + orderNumber(order) : '', details,
    due !== undefined ? 'المتبقي شامل التوصيل ' + money(due) : '',
    'يمكنك تحويل قيمة الطلب والتوصيل. يرجى إرفاق الإيصال في المحادثة لتأكيد الاستلام.',
  ].filter(Boolean).join('\n');

  return <details className="transfer-card rukn-transfer">
    <summary><Landmark size={17}/> بيانات الحوالة <ChevronDown size={16} aria-hidden="true"/></summary>
    {bank ? <>
      <dl>{rows.map(([key, label]) => <div key={key}>
        <dt>{key === 'iban' ? 'IBAN' : label}</dt>
        <dd><bdi>{bank[key]}</bdi></dd>
      </div>)}</dl>
      <div className="transfer-actions">
        <CopyButton value={bank.number} label="رقم الحساب" caption="نسخ رقم الحساب"/>
        {due !== 0 && <CopyButton value={message} label="رسالة الحوالة" caption="نسخ رسالة الحوالة"/>}
      </div>
      <small>الحوالة ممكن تشمل التوصيل. اطلب الإيصال في المحادثة وتأكد من وصول المبلغ قبل تسجيله.</small>
    </> : <p>لم يُضف حساب المتجر بعد. يضيفه المدير من الإعدادات.</p>}
  </details>;
}

const movementDate = new Intl.DateTimeFormat('ar-LY', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Tripoli',
});

function PaymentHistory({history}: {history: NonNullable<Order['paymentHistory']>}) {
  if (!history.length) return null;
  return <details className="payment-history" open>
    <summary><History size={17}/> سجل الدفعات <b>{history.length}</b><ChevronDown size={16} aria-hidden="true"/></summary>
    <ol>
      {[...history].reverse().map((entry, index) => {
        const reversed = entry.amount < 0;
        const date = Date.parse(entry.at);
        return <li key={index} className={reversed ? 'reversal' : ''}>
          <div>
            <strong>{reversed ? 'عكس دفعة' : 'دفعة'} · {money(Math.abs(entry.amount))}</strong>
            <span>{[entry.method, entry.by].filter(Boolean).join(' · ')}</span>
          </div>
          <div>
            {Number.isFinite(date) && <time dateTime={entry.at}>{movementDate.format(date)}</time>}
            <span>إجمالي المدفوع {money(entry.total)}</span>
          </div>
        </li>;
      })}
    </ol>
  </details>;
}

type PaymentProps = {
  order: Order;
  admin: boolean;
  busy: boolean;
  run: (name: string, data: Record<string, unknown>, message: string) => void;
};

export function Payments({order, admin, busy, run}: PaymentProps) {
  const [raw, setRaw] = useState('');
  const [method, setMethod] = useState(electronic);
  const [reverse, setReverse] = useState(false);
  const gross = orderTotal(order);
  const due = Math.max(0, Number((gross - order.paid).toFixed(2)));
  const amount = Number(raw);
  const limit = reverse ? order.paid : due;
  const valid = amount > 0 && amount <= limit && Number(amount.toFixed(2)) === amount;
  const stage = displayStage(order);
  const pending = !!order.shipmentReference && order.darbStatus === 'pending' && order.status === 'confirmed';
  const locked = !!order.shipmentReference && !pending && !['delivered', 'cancelled', 'returned'].includes(order.status);
  const closed = ['cancelled', 'returned', 'returning', 'released'].includes(stage) || ['cancelled', 'returned'].includes(order.status);
  const review = !!order.paymentReview || stage === 'attention' || (stage === 'delivered' && due > 0);
  const canAdd = !closed && due > 0;
  const canReverse = order.paid > 0;
  const canManage = admin && !order.deletedAt && !order.carrierDeletedAt && order.status !== 'creating';
  const label = closed ? (order.paid ? 'مراجعة استرداد' : 'لا تحصيل')
    : review ? 'تحتاج مطابقة' : !due ? 'مسدّد بالكامل' : order.paid ? 'دفع جزئي' : 'غير مسدّد';
  const record = [
    'ركن · طلب ' + orderNumber(order),
    order.shipmentReference ? 'درب السبيل ' + order.shipmentReference : '',
    'المنتجات ' + money(gross - order.deliveryFee), 'التوصيل ' + money(order.deliveryFee),
    'الإجمالي ' + money(gross), 'المدفوع ' + money(order.paid), label,
    closed || review ? '' : 'المتبقي ' + money(due),
  ].filter(Boolean).join('\n');

  function submit() {
    if (!valid || busy || !canManage || !(reverse ? canReverse : canAdd)) return;
    const action = reverse ? 'عكس دفعة' : 'تأكيد استلام';
    const warning = [
      reverse ? 'عكس الدفعة يغيّر السجل ولا يردّ الأموال للزبون.' : '',
      locked ? 'ستُسجّل في ركن فقط. راجع المطلوب مع المندوب.' : '',
    ].filter(Boolean).join('\n');
    if (!window.confirm(action + ' ' + money(amount) + ' للطلب ' + orderNumber(order) + '؟' + (warning ? '\n' + warning : ''))) return;
    run('addPayment', {amount, method, reverse, version: order.updatedAt},
      pending ? 'حُفظت الدفعة وأُرسل التعديل لدرب السبيل' : 'حُفظت الحركة في ركن');
  }

  return <section className="detail-section payments payment-details" aria-labelledby="detail-collection-title">
    <h3 id="detail-collection-title" tabIndex={-1}><CreditCard size={20}/> تفاصيل الدفع <span className="payment-state">{label}</span></h3>
    <div className="pay-totals">
      <span>شامل التوصيل<b>{money(gross)}</b></span>
      <span>المدفوع في ركن<b>{money(order.paid)}</b></span>
      <span>{closed ? 'للتحصيل' : review ? 'للمطابقة' : 'المتبقي'}<b>{closed ? money(0) : review ? '—' : money(due)}</b></span>
      {!closed && !review && gross > 0 && <progress aria-label="نسبة السداد" max={gross} value={order.paid}/>}
    </div>
    <div className="payment-costs">
      <span>المنتجات <b>{money(gross - order.deliveryFee)}</b></span>
      <span>التوصيل <b>{money(order.deliveryFee)}</b></span>
      <span>الطريقة <b>{order.paymentMethod || 'كاش'}</b></span>
    </div>
    {closed && canReverse && <p role="alert">راجع ردّ {money(order.paid)} للزبون. عكس الدفعة يحدّث السجل فقط ولا يحوّل الأموال.</p>}
    {!closed && review && <p role="alert">{stage === 'delivered'
      ? 'تم التسليم. طابق مبالغ التحصيل مع كشف درب السبيل قبل طلب أي مبلغ من الزبون.'
      : order.paymentReview ? 'آخر دفعة مسجّلة في ركن فقط. راجع التحصيل مع المندوب قبل التسليم.'
        : 'راجع حالة شحنة درب السبيل قبل تأكيد المبلغ للزبون.'}</p>}
    <CopyButton caption="نسخ ملخص الدفع" label="ملخص الدفع" value={record}/>
    {canAdd && !review && <TransferCard order={order} due={due}/>}
    {canManage && (canAdd || canReverse) && <div className="pay-entry">
      {canReverse && <button type="button" className="edit-reversal" disabled={busy} aria-pressed={reverse}
        onClick={() => {setReverse(!reverse); setRaw('')}}>
        <Undo2 size={15}/> {reverse ? (canAdd ? 'الرجوع لإضافة دفعة' : 'إلغاء العكس') : 'عكس مبلغ مسجّل'}
      </button>}
      {(reverse || canAdd) && <>
        <label>{reverse ? 'قيمة العكس' : 'دفعة جديدة'}
          <input type="number" min="0.01" max={limit} step="0.01" inputMode="decimal" disabled={busy}
            placeholder="0.00" value={raw} onChange={e => setRaw(e.target.value)} aria-invalid={!!raw && !valid}/>
        </label>
        <label>طريقة الدفع
          <select value={method} disabled={busy} onChange={e => setMethod(e.target.value)}>
            <option>{electronic}</option><option>كاش</option>
          </select>
        </label>
        <button type="button" className="pay-mode" disabled={busy} onClick={() => setRaw(String(limit))}>
          {reverse ? 'عكس كامل المدفوع' : review ? 'تعبئة فرق السجل' : 'دفع كامل المتبقي'} · {money(limit)}
        </button>
        {raw && <small role="status">{valid
          ? closed || review ? 'إجمالي المدفوع بعد التسجيل ' + money(order.paid + (reverse ? -amount : amount))
            : 'المتبقي بعد التسجيل ' + money(due + (reverse ? amount : -amount))
          : 'أدخل مبلغًا موجبًا حتى ' + money(limit) + ' بمنزلتين عشريتين كحد أقصى.'}</small>}
        <small>{locked ? 'تُسجّل الحركة في ركن فقط. راجع التحصيل مع المندوب.'
          : pending ? 'يُرسل المتبقي إلى درب السبيل.' : 'التسجيل في ركن فقط.'}</small>
        <button type="button" className="btn primary" disabled={busy||!valid} onClick={submit}>
          {reverse ? 'تأكيد العكس' : 'إضافة الدفعة'}
        </button>
      </>}
    </div>}
    <PaymentHistory history={order.paymentHistory || []}/>
  </section>;
}
