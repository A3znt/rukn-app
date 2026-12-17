import {createContext,useContext,useState} from 'react';
import {displayStage} from './order-view';
import {CreditCard,Landmark} from 'lucide-react';
import {money,orderNumber,orderTotal,type Order,type Settings} from './api';
import CopyButton from './CopyButton';
import './payments.css';

export const electronic='الدفع الإلكتروني';
type Account=NonNullable<Settings['transfer']>;
export const BankContext=createContext<Settings['transfer']>(null);
const fields=[['bank','المصرف',44],['branch','الفرع',40],['holder','اسم المستفيد',55],['number','رقم الحساب',40],['iban','IBAN (اختياري)',34]] as const;
const blank:Account={bank:'',branch:'',holder:'',number:'',iban:''};
export function BankEditor({value,change}:{value:Settings['transfer'];change:(v:Account)=>void}){
 return <section className="bank-editor"><h3><Landmark size={18}/> حساب حوالات ركن</h3>
 <p>هذه البيانات تظهر للفريق وتُرسل للمندوب في ملاحظات الشحنات الجديدة والمعدّلة. أدخل حساب المتجر المخصص لاستقبال الحوالات.</p>
 {fields.map(([key,label,max])=><label key={key}>{label}<input dir={key==='number'||key==='iban'?'ltr':'rtl'} maxLength={max} value={value?.[key]||''} onChange={e=>change({...blank,...value,[key]:e.target.value})}/></label>)}
 </section>
}

export function TransferCard({order,due}:{order?:Order;due?:number}){
 const bank=useContext(BankContext);
 const details=bank?fields.filter(([key])=>bank[key]).map(([key,label])=>(key==='iban'?'IBAN':label)+' · '+bank[key]).join('\n'):'';
 const message=['ركن | '+electronic,order?'الطلب '+orderNumber(order):'',details,due!==undefined?'المتبقي شامل التوصيل '+money(due):'','يمكنك تحويل قيمة الطلب والتوصيل. يرجى إرفاق الإيصال في المحادثة لتأكيد الاستلام.'].filter(Boolean).join('\n');
 return <details className="transfer-card"><summary><Landmark size={17}/> بيانات الحوالة</summary>
 {bank?<><p>{details}</p><div><CopyButton value={bank.number} label="رقم الحساب"/>{due!==0&&<CopyButton value={message} label="رسالة الحوالة"/>}</div></>:<p>لم يُضف حساب المتجر بعد. يضيفه المدير من الإعدادات.</p>}
 <small>يمكن للزبون تحويل قيمة التوصيل أيضًا. يُرفق الإيصال في المحادثة ويؤكّد المتجر الاستلام قبل تصفير المتبقي.</small>
 </details>
}

export function Payments({order,admin,busy,run}:{order:Order;admin:boolean;busy:boolean;run:(name:string,data:Record<string,unknown>,message:string)=>void}){
 const [raw,setRaw]=useState('');
 const [method,setMethod]=useState(electronic);
 const [reverse,setReverse]=useState(false);
 const gross=orderTotal(order),due=Math.max(0,Number((gross-order.paid).toFixed(2)));
 const amount=Number(raw),limit=reverse?order.paid:due;
 const valid=amount>0&&amount<=limit&&Number(amount.toFixed(2))===amount;
 const pending=!!order.shipmentReference&&order.darbStatus==='pending'&&order.status==='confirmed';
 const locked=!!order.shipmentReference&&!pending&&!['delivered','cancelled','returned'].includes(order.status);
 const stage=displayStage(order);
 const closed=['cancelled','returned','returning','released'].includes(stage)||['cancelled','returned'].includes(order.status);
 const review=!!order.paymentReview||stage==='attention';
 const label=closed?(order.paid?'مراجعة استرداد':'لا تحصيل'):review?'تحتاج مطابقة':!due?'مسدّد بالكامل':order.paid?'دفع جزئي':'غير مسدّد';
 const record=['ركن · طلب '+orderNumber(order),order.shipmentReference?'درب السبيل '+order.shipmentReference:'',
  'المنتجات '+money(gross-order.deliveryFee),'التوصيل '+money(order.deliveryFee),'الإجمالي '+money(gross),
  'المدفوع '+money(order.paid),label,closed||review?'':'المتبقي '+money(due)].filter(Boolean).join('\n');
 function submit(){
  if(!valid||busy)return;
  const action=reverse?'عكس دفعة':'تأكيد استلام';
  if(!window.confirm(action+' '+money(amount)+' للطلب '+orderNumber(order)+'؟'+(locked?' ستُسجّل في ركن فقط. راجع المطلوب مع المندوب.':'')))return;
  run('addPayment',{amount,method,reverse,version:order.updatedAt},pending?'حُفظت الدفعة وأُرسل التعديل لدرب السبيل':'حُفظت الحركة في ركن');
 }
 return <div className="detail-section payments">
 <h3 id="detail-collection-title" tabIndex={-1}><CreditCard size={20}/>تفاصيل الدفع <span className="payment-state">{label}</span></h3>
 <div className="payment-breakdown"><span>المنتجات <b>{money(gross-order.deliveryFee)}</b></span><span>التوصيل <b>{money(order.deliveryFee)}</b></span><span>الطريقة <b>{order.paymentMethod||'كاش'}</b></span></div>
 <div className="pay-totals"><span>شامل التوصيل<b>{money(gross)}</b></span><span>المدفوع<b>{money(order.paid)}</b></span><span>{closed?'للتحصيل':(stage==='delivered'&&due)||review?'للمطابقة':'المتبقي'}<b>{money(closed?0:due)}</b></span></div>
 {!closed&&gross>0&&<progress aria-label="نسبة السداد" max={gross} value={order.paid}/>}
 {closed&&order.paid>0&&<p role="alert">راجع ردّ {money(order.paid)} للزبون. عكس الدفعة يحدّث السجل فقط ولا يحوّل الأموال.</p>}
 <CopyButton caption="نسخ ملخص الدفع" label="ملخص الدفع" value={record}/>
 {order.paymentReview&&<p role="alert">راجع مبلغ التحصيل مع المندوب قبل التسليم. آخر دفعة مسجّلة في ركن فقط.</p>}
 {!closed&&!review&&due>0&&<TransferCard order={order} due={due}/>}
 {admin&&!order.deletedAt&&!order.carrierDeletedAt&&order.status!=='creating'&&<div className="pay-entry">
  {order.paid>0&&<button className="pay-mode" onClick={()=>{setReverse(!reverse);setRaw('')}}>{reverse?'الرجوع لإضافة دفعة':'عكس مبلغ مسجّل'}</button>}
  {(reverse||(!closed&&due>0))&&<>
   <label>{reverse?'قيمة العكس':'دفعة جديدة'}<input type="number" min="0.01" max={limit} step="0.01" inputMode="decimal" placeholder="0.00" value={raw} onChange={e=>setRaw(e.target.value)}/></label>
   <label>الطريقة<select value={method} onChange={e=>setMethod(e.target.value)}><option>{electronic}</option><option>كاش</option></select></label>
   <button className="pay-mode" onClick={()=>setRaw(String(limit))}>{reverse?'عكس كامل المدفوع':'دفع كامل المتبقي'} · {money(limit)}</button>
   {raw&&<small role="status">{valid?(closed?'المدفوع بعد العكس '+money(order.paid-amount):'المتبقي بعد التسجيل '+money(due+(reverse?amount:-amount))):'أدخل مبلغًا موجبًا حتى '+money(limit)}</small>}
   <small>{locked?'الشحنة تجاوزت مرحلة التعديل. راجع المندوب قبل التحصيل.':pending?'يُرسل المتبقي إلى درب السبيل.':'التسجيل في ركن فقط.'}</small>
   <button className="btn primary" disabled={busy||!valid} onClick={submit}>{reverse?'تأكيد العكس':'إضافة الدفعة'}</button>
  </>}
 </div>}
 {order.paymentHistory?.length?<details className="payment-history" open><summary>سجل الدفعات ({order.paymentHistory.length})</summary>
 {[...order.paymentHistory].reverse().map((p,i)=><p key={i}><b>{p.amount<0?'عكس':'دفعة'} {money(Math.abs(p.amount))}</b> · {p.method} · {p.by}<br/>{new Date(p.at).toLocaleString('ar-LY',{timeZone:'Africa/Tripoli'})} · إجمالي المدفوع {money(p.total)}</p>)}</details>:null}
 </div>
}
