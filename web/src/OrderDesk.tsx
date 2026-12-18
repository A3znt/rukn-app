import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {AlarmClock,Bookmark,Boxes,ChevronDown,ChevronLeft,MessageSquareWarning,Printer,RefreshCw,Trash2,Wallet,X} from 'lucide-react';
import {api,orderNumber,money,orderTotal,type Order} from './api';
import {blankScope,codeList,rowCodes,taskMatches,displayStage,narrowOrders,type DisplayStage,type OrderSort} from './order-view';
import {stageNames} from '../../shared/shipment-stage.mjs';
import {needsPacking} from '../../shared/inventory.mjs';

type View={scope:typeof blankScope;filter:DisplayStage|'all';sort:OrderSort};
type Desk={revision:string;views:Array<View&{name:string}>;marks:Record<string,string>};
const shortcuts=[
 {key:'packing',title:'التجهيز',icon:Boxes},
 {key:'due',title:'اتصال مستحق',icon:AlarmClock},
 {key:'balance',title:'تسوية التحصيل',icon:Wallet},
 {key:'sms',title:'مراجعة الرسائل',icon:MessageSquareWarning}
];

export function CodeResults({query,rows,clear}:{query:string;rows:Order[];clear:()=>void}){
 const codes=codeList(query);
 if(!codes.length)return null;
 const found=new Set(rows.flatMap(rowCodes));
 const missing=codes.filter(c=>!found.has(c));
 return <aside className="desk-result" role="status"><strong>{codes.length-missing.length} من {codes.length} كود · {rows.length} طلب</strong>
 <button onClick={clear} aria-label="مسح الأكواد"><X size={16}/></button>
 {!!missing.length&&<span>خارج النتائج الحالية <bdi>{missing.join('، ')}</bdi></span>}</aside>
}

export function DeskFilters({scope,orders,change}:{scope:View['scope'];orders:Order[];change:(s:View['scope'])=>void}){
 const methods=Array.from(new Set(orders.map(o=>o.paymentMethod).filter(Boolean)));
 return <>
  <select aria-label="طريقة الدفع" value={scope.payment} onChange={e=>change({...scope,payment:e.target.value})}><option value="">كل طرق الدفع</option>{methods.map(m=><option key={m}>{m}</option>)}</select>
  <div className="desk-dates">{(['from','to'] as const).map(k=><label key={k}>{k==='from'?'من تاريخ':'إلى تاريخ'}<input type="date" value={scope[k]} min={k==='to'?scope.from:undefined} max={k==='from'?scope.to:undefined} onChange={e=>change({...scope,[k]:e.target.value,days:0})}/></label>)}</div>
  {scope.to&&scope.from>scope.to&&<small role="alert">تاريخ البداية بعد النهاية</small>}
 </>
}

type Props={orders:Order[];rows:Order[];view:View;apply:(v:View)=>void;open:(o:Order)=>void;batch:boolean;filtered:boolean};
export default function OrderDesk({orders,rows,view,apply,open,batch,filtered}:Props){
 const [desk,setDesk]=useState<Desk>({revision:'',views:[],marks:{}});
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 const [name,setName]=useState('');
 const [onlyLeft,setLeft]=useState(false);
 const [printing,setPrinting]=useState(false);
 const [flash,setFlash]=useState('');
 async function run(input:Record<string,unknown>={},message=''){
  setBusy(true);setError('');setFlash('');
  try{
   const result=await api<Desk>('orderDesk',{...input,revision:desk.revision});
   setDesk(result);setFlash(message);
   if(input.operation==='save')setName('');
  }catch(e){setError(e instanceof Error?e.message:'تعذّر تحميل القائمة')}
  finally{setBusy(false)}
 }
 useEffect(()=>{void run()},[]);
 useEffect(()=>{
  if(!printing)return;
  const done=()=>setPrinting(false);
  window.addEventListener('afterprint',done);
  const timer=setTimeout(()=>window.print(),100);
  return ()=>{clearTimeout(timer);window.removeEventListener('afterprint',done)};
 },[printing]);
 const list=rows.filter(needsPacking);
 const checked=(o:Order)=>Boolean(o.updatedAt)&&desk.marks[o.id]===o.updatedAt;
 const remaining=list.filter(o=>!checked(o));
 const pick=onlyLeft?remaining:list;
 const groups=new Map<string,Order[]>();
 const lines=new Map<string,{label:string;quantity:number}>();
 for(const o of pick){
  const city=o.city||'دون مدينة';
  groups.set(city,[...(groups.get(city)||[]),o]);
  for(const i of o.items?.length?o.items:[o]){
   const id=JSON.stringify([i.warehouseProductId,i.warehouseVariantId,i.sku,i.product,i.widthCM,i.heightCM,i.lengthCM]);
   const size=i.widthCM&&i.heightCM&&i.lengthCM?' · '+[i.widthCM,i.heightCM,i.lengthCM].join('×'):'';
   lines.set(id,{label:i.product+(i.sku&&!i.product.includes(i.sku)?' · '+i.sku:'')+size,quantity:(lines.get(id)?.quantity||0)+i.quantity});
  }
 }
 const pieces=[...lines.values()].reduce((sum,line)=>sum+line.quantity,0);
 const baseline:View={scope:blankScope,filter:'all',sort:'newest'};
 const task=view.scope.task;
 const due=rows.reduce((n,o)=>n+(taskMatches(o,'balance')?orderTotal(o)-o.paid:0),0);
 const sheet=<div className="desk-sheet">
   <div className="pick-head"><strong>القطع المطلوبة</strong><span>القطع {pieces} · المدن {groups.size}</span></div>
   {[...lines].map(([id,item])=><div className="pick-line" key={id}><span>{item.label}</span><b>× {item.quantity}</b></div>)}
   {[...groups].sort(([a],[b])=>a.localeCompare(b,'ar')).map(([city,items])=><section key={city}><h4>{city} · {items.length}</h4>
   {items.map(o=><div key={o.id} className="pick-row">
     <label><input aria-label={'تجهيز '+orderNumber(o)} type="checkbox" disabled={busy||!!error} checked={checked(o)} onChange={e=>void run({operation:'mark',id:o.id,version:o.updatedAt,checked:e.target.checked})}/>
     <span><strong><bdi>{orderNumber(o)}</bdi> {o.area!==o.city?o.area:''}</strong>
      {o.shipmentReference&&<small>درب السبيل <bdi>{o.shipmentReference}</bdi></small>}
      <small>{(o.items?.length?o.items:[o]).map(i=>(i.sku||i.product)+' × '+i.quantity).join('، ')}</small></span></label>
     <button type="button" aria-label={'تفاصيل '+orderNumber(o)} onClick={()=>open(o)}><ChevronLeft size={17}/></button>
   </div>)}</section>)}
 </div>;
 return <div className="desk">
  <details className="work-tools" open={batch||undefined}><summary><Boxes size={17}/> مهام الطلبات <small>التجهيز والتسوية والرسائل</small><ChevronDown size={16}/></summary><div className="work-tools-body">
  <div className="desk-shortcuts">{shortcuts.map(({key,title,icon:Icon})=><button key={key} aria-pressed={task===key} onClick={()=>apply(task===key?baseline:{...baseline,scope:{...blankScope,task:key}})}>
    <span><Icon size={17}/><strong>{orders.filter(o=>taskMatches(o,key)).length}</strong></span>{title}</button>)}</div>
  <details className="desk-saved"><summary><Bookmark size={17}/>عروضي المحفوظة <b>{desk.views.length}</b><ChevronDown size={16}/></summary>
    <p>احفظ الحالة والفلاتر والترتيب على حسابك. نص البحث وأرقام الزبائن لا تُحفظ.</p>
    {desk.views.map(v=><div className="view-row" key={v.name}><button onClick={()=>apply(v)}>{v.name}<b>{narrowOrders(orders,v.scope).filter(o=>v.filter==='all'||displayStage(o)===v.filter).length}</b></button>
    <button aria-label={'حذف العرض '+v.name} disabled={busy} onClick={()=>{if(window.confirm('حذف العرض «'+v.name+'» من حسابك؟'))void run({operation:'remove',name:v.name},'حُذف العرض فقط')}}><Trash2 size={16}/></button></div>)}
    <form onSubmit={e=>{e.preventDefault();if(!busy&&name.trim())void run({operation:'save',view:{...view,name}},'تم حفظ العرض')}}>
     <input aria-label="اسم العرض" required maxLength={36} value={name} onChange={e=>setName(e.target.value)} placeholder="مثلاً مؤجلات طرابلس"/>
     <button disabled={busy||!name.trim()}>حفظ العرض</button>
    </form>
    {flash&&<small role="status">{flash}</small>}
  </details>

  {list.length>0&&<details className="pick-desk"><summary><Boxes size={18}/>{batch?'تجهيز المحدد':'قائمة التجهيز'}<b>{list.length-remaining.length} / {list.length}</b><ChevronDown size={17}/></summary>
   <p>علاماتك خاصة بحسابك. تعديل الطلب يلغي علامته. التأشير لا يخصم من المخزون ولا يرسل شحنة.</p>
   <progress value={list.length-remaining.length} max={list.length} aria-label="تقدّم التجهيز"/>
   <div className="pick-buttons"><button aria-pressed={onlyLeft} onClick={()=>setLeft(!onlyLeft)}>المتبقي ({remaining.length})</button><button onClick={()=>void run()} disabled={busy} aria-label="تحديث التجهيز"><RefreshCw size={16}/></button><button disabled={!pick.length||busy||!!error} onClick={()=>setPrinting(true)}><Printer size={16}/>طباعة الكشف</button></div>
   {pick.length?sheet:<strong>اكتمل التجهيز</strong>}
  </details>}
  {batch&&rows.length>list.length&&<small>استُبعد {rows.length-list.length} من كشف التجهيز بسبب حالة الشحنة.</small>}
  </div></details>
  {filtered&&<div className="desk-applied"><span>{shortcuts.find(s=>s.key===task)?.title||(view.scope.from&&view.scope.from===view.scope.to?'طلبات '+view.scope.from:view.filter!=='all'?stageNames[view.filter]:'نتائج مخصّصة')}{task==='balance'?' · '+money(due):''}</span><button onClick={()=>apply(baseline)}><X size={14}/>عرض الكل</button></div>}
  {task==='balance'&&<small className="task-help">المتبقي حسب الدفعات المسجّلة في ركن للطلبات المسلّمة {batch?'المحددة':''}. طابقه مع كشف درب السبيل قبل التسوية.</small>}
  {task==='sms'&&<small className="task-help">رسائل فشل إرسالها أو لم تتأكد حالتها. راجع سجل رِسالة قبل إعادة الإرسال.</small>}
  {task==='due'&&<small className="task-help">طلبات مؤجلة أو تعذّر توصيلها وحان موعد الاتصال المسجّل بتوقيت ليبيا.</small>}
  {error&&<div role="alert" className="desk-error">{error}<button onClick={()=>void run()} disabled={busy}>إعادة التحميل</button></div>}
  {printing&&createPortal(<section className="paper-pick" dir="rtl"><h2>ركن · كشف تجهيز {pick.length} طلب</h2><p>{new Date().toLocaleString('ar-LY',{timeZone:'Africa/Tripoli'})}</p>{sheet}</section>,document.body)}
 </div>
}
