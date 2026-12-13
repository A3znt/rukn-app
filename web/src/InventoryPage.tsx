import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, CircleAlert, Factory, Layers3, RefreshCw, Search } from 'lucide-react';
import { demandPlan, stockKey, stockStatus, type StockRow } from '../../shared/inventory.mjs';
import { api, orderNumber, type Order, type WarehouseProduct } from './api';
import './inventory.css';

type CatalogRow = { productId: string; variantId: string; name: string; sku: string; attributes: string; active: boolean };
type Filter = 'all' | 'ready' | 'making' | 'low' | 'untracked';
const labels = { untracked: 'غير مسجّل', empty: 'نفد الجاهز', low: 'الجاهز قليل', ready: 'متوفر' };
const dateTime = new Intl.DateTimeFormat('ar-LY', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Tripoli' });
const numeric = (value: string) => value !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 100000;

export default function InventoryPage({ editable, orders, open }: { editable: boolean; orders:Order[]; open:(o:Order)=>void }) {
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [stock, setStock] = useState<StockRow[]>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [onlyDemand,setOnlyDemand]=useState(false);
  const [editor, setEditor] = useState<CatalogRow | null>(null);
  const [change, setChange] = useState('');
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  function closeEditor() { setEditor(null); requestAnimationFrame(() => returnFocus.current?.focus()); }
  async function refresh() {
    setLoading(true); setError('');
    try {
      const [products, records] = await Promise.all([api<WarehouseProduct[]>('warehouseProducts'), api<StockRow[]>('listStock')]);
      setCatalog(products.flatMap((p) => p.variants.map((v) => ({
        productId:p.id, variantId:v.id, name:p.name, sku:v.sku,
        attributes:v.attributes.map(({ value }) => value).join(' · '),
        active:p.isPublished && !p.isBlocked,
      }))));
      setStock(records);
    } catch { setError('تعذر تحديث المخزون. تحقق من الاتصال وحاول مجددًا.'); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    void refresh();
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible'&&!document.querySelector('.inventory-editor'))void refresh()},300000);
    return ()=>window.clearInterval(timer);
  }, []);
  const plan=useMemo(()=>demandPlan(orders,stock||[]),[orders,stock]);
  const gaps=plan.filter(p=>(p.shortage??0)>0);
  const unknownDemand=plan.filter(p=>!p.row).length;
  const inventory = useMemo(() => {
    const records = new Map(stock?.map((r) => [stockKey(r.productId, r.variantId), r]));
    return catalog.map((item) => {
      const key = stockKey(item.productId, item.variantId);
      const row = records.get(key);
      return { item, key, row, status: stockStatus(row) };
    });
  }, [catalog, stock]);
  const active = inventory.filter(({ item }) => item.active);
  const ready = active.reduce((sum, { row }) => sum + (row?.ready || 0), 0);
  const making = active.reduce((sum, { row }) => sum + (row?.making || 0), 0);
  const low = active.filter(({ status }) => status === 'low' || status === 'empty').length;
  const hasCounts=active.some(item=>item.row);
  const unknown = active.filter(({ status }) => status === 'untracked').length;
  const needle = query.trim().toLowerCase();
  const visible = inventory.filter(({ item, row, status, key }) =>
    (!onlyDemand||plan.some(p=>p.key===key)) &&
    [item.name,item.sku,item.attributes].join(' ').toLowerCase().includes(needle) &&
    (filter === 'all' || item.active && (filter === 'ready' && Boolean(row?.ready) || filter === 'making' && Boolean(row?.making) ||
      filter === 'low' && (status === 'low' || status === 'empty') || filter === 'untracked' && status === 'untracked')));
  const maximum = Math.max(1, ...inventory.map(({ row }) => (row?.ready || 0) + (row?.making || 0)));
  const cards = [
    { key:'ready', icon:Box, name:'جاهز للبيع', value:hasCounts?ready:'—', unit:'وحدة' },
    { key:'making', icon:Factory, name:'قيد التصنيع', value:hasCounts?making:'—', unit:'وحدة' },
    { key:'low', icon:CircleAlert, name:'جاهز قليل أو نافد', value:hasCounts?low:'—', unit:'صنف' },
    { key:'untracked', icon:Layers3, name:'كميته غير مسجّلة', value:unknown, unit:'صنف' },
  ] as const;
  const editing = editor ? inventory.find(({ item }) => item === editor || item.productId === editor.productId && item.variantId === editor.variantId) : undefined;
  return <div className="inventory-page">
    <header className="inventory-hero"><div><span>ركن · المخزون والتصنيع</span><h1>المخزون والتجهيز</h1><p>تابع الكميات حسب الصنف، واضغط على أي بطاقة لتصفية القائمة.</p></div>
      <button type="button" className="btn ghost" onClick={() => void refresh()} disabled={loading}><RefreshCw size={17} /> تحديث</button></header>
    {error && <div className="notice attention" role="alert"><CircleAlert size={18} /><span>{error}{stock && ' المعروض هو آخر تحديث ناجح.'}</span></div>}
    {loading && !stock && <p role="status">جاري تحميل الكتالوج والكميات…</p>}
    {stock && <>
      <div className="inventory-cards" aria-label="ملخص الأصناف النشطة">
        {cards.map(({ key,icon:Icon,name,value,unit }) => <button type="button" key={key} aria-pressed={filter === key}
          onClick={() => {setOnlyDemand(false);setFilter(filter === key ? 'all' : key)}}><Icon size={20} aria-hidden="true" /><span>{name}</span><strong>{value} <small>{unit}</small></strong></button>)}
      </div>
      <section className="rk-demand panel">
        <header><h2>احتياج التجهيز</h2><span>{editable?'كل الطلبات':'طلباتك فقط'}</span></header>
        <p>قيد التجهيز والمعالجة · مقارنة بالعدّ المسجّل في ركن، بدون خصم أو حجز.</p>
        <div className="demand-totals">
          <div>المطلوب<b>{plan.reduce((n,p)=>n+p.requested,0)}</b></div>
          <div>ينقص الجاهز<b>{unknownDemand?'—':gaps.reduce((n,p)=>n+Number(p.shortage),0)}</b></div>
          <div>بعد التصنيع<b>{unknownDemand?'—':gaps.reduce((n,p)=>n+Number(p.make),0)}</b></div>
        </div>
        {unknownDemand>0&&<p role="status">سجّل كميات الأصناف المتبقية ({unknownDemand}) لمعرفة إجمالي النقص. العجز المؤكد حاليًا {gaps.reduce((n,p)=>n+Number(p.shortage),0)} قطعة من الأصناف المسجّلة.</p>}
        {plan.map(p=><details key={p.key}><summary><span>{p.name} × {p.requested}</span><b>{!p.row?'غير مسجّل':p.shortage?'ينقص '+p.shortage:'يكفي'}</b></summary>
          <p>{p.row?'جاهز '+p.row.ready+' · قيد التصنيع '+p.row.making+' · المطلوب تصنيعه إضافةً إلى ذلك '+p.make:p.linked?'سجّل الكمية الفعلية للصنف أولًا.':'الصنف غير مربوط بقياس في الكتالوج.'}</p>
          {editable&&inventory.some(x=>x.key===p.key)&&<button className="stock-direct" type="button" disabled={loading} onClick={e=>{
            const found=inventory.find(x=>x.key===p.key);
            if(found){returnFocus.current=e.currentTarget;setChange('');setEditor(found.item)}
          }}>{p.row?'تعديل الكمية':'تسجيل الكمية'}</button>}
          {orders.filter(o=>p.orders.includes(o.id)).map(o=><button type="button" key={o.id} onClick={()=>open(o)}><bdi>{orderNumber(o)}</bdi> · {o.city}</button>)}
        </details>)}
        {plan.length>0?<button type="button" aria-pressed={onlyDemand} onClick={()=>{setOnlyDemand(!onlyDemand);setQuery('');setFilter('all')}}>{onlyDemand?'عرض كل الأصناف':'عرض الأصناف المطلوبة فقط'}</button>:<small>لا توجد طلبات للتجهيز حاليًا.</small>}
      </section>
      <section className="inventory-board panel" aria-labelledby="stock-heading">
        <div className="inventory-board-head"><div><h2 id="stock-heading">الكميات حسب الصنف</h2><p>قيد التصنيع لا يُحسب جاهزًا للبيع. العدّ يدوي ولا يُخصم تلقائيًا من الطلبيات.</p></div>
          <label className="search"><Search size={17} aria-hidden="true" /><input aria-label="ابحث في المخزون" type="search" placeholder="اسم المنتج أو كود الصنف" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
        <div className="inventory-legend"><span><i /> جاهز</span><span><i /> قيد التصنيع</span><button type="button" className="btn ghost" onClick={() => { setQuery('');setFilter('all');setOnlyDemand(false); }} disabled={!onlyDemand && filter === 'all' && !query}>عرض الكل</button></div>
        <div className="inventory-rows">{visible.length === 0 && <p role="status">ما فيش أصناف مطابقة.</p>}
          {visible.map(({ item, key, row, status }) => <article key={key} className="inventory-row">
            <div><h3>{item.name}</h3><p><bdi>{item.sku}</bdi>{item.attributes ? ' · ' + item.attributes : ''}</p><span className={'inventory-state '+status}>{item.active ? labels[status] : 'غير متاح للطلب في درب السبيل'}</span></div>
            <div className="inventory-data">
              {row ? <><svg className="inventory-bar" aria-hidden="true" viewBox={`0 0 ${maximum} 10`} preserveAspectRatio="none" width="100%" height="10">
                <rect x={maximum-row.ready} width={row.ready} height="10" fill="#59765d"/>
                <rect x={maximum-row.ready-row.making} width={row.making} height="10" fill="#b27a48"/>
              </svg>
                <small>جاهز: <b>{row.ready}</b> · قيد التصنيع: <b>{row.making}</b></small><small>آخر تحديث: {dateTime.format(new Date(row.updatedAt))}</small></> : <small>الكميات غير مسجّلة. هذا لا يعني أن المخزون صفر.</small>}
              {editable && row?.history?.length ? <details className="stock-log"><summary>الكميات السابقة</summary>{row.history.map((h,i)=><small key={i}>{dateTime.format(new Date(h.updatedAt))} · جاهز {h.ready} · تصنيع {h.making}</small>)}</details>:null}
            </div>
            {editable && <button type="button" className="btn ghost" aria-label={(row ? 'تعديل ' : 'إضافة كمية ') + item.name + ' ' + item.sku} disabled={loading} onClick={(event) => {returnFocus.current=event.currentTarget;setChange('');setEditor(item);}}>{row ? 'تعديل الكمية' : 'إضافة كمية'}</button>}
          </article>)}
        </div>
      </section>
      {change && <p className="inventory-saved" role="status">{change}</p>}
    </>}
    {editor && <StockEditor key={stockKey(editor.productId,editor.variantId)} item={editor} entry={editing?.row}
      onClose={closeEditor} onSaved={(row) => {
        setStock((current) => [...(current || []).filter((item) => item.productId !== row.productId || item.variantId !== row.variantId),row]);
        closeEditor();setChange('تم حفظ كميات '+editor.name+' · '+editor.sku);
      }} />}
  </div>;
}

function StockEditor({ item, entry, onClose, onSaved }: { item:CatalogRow; entry?:StockRow; onClose:()=>void; onSaved:(entry:StockRow)=>void }) {
  const [ready,setReady]=useState(String(entry?.ready ?? ''));
  const [making,setMaking]=useState(String(entry?.making ?? 0));
  const [threshold,setThreshold]=useState(String(entry?.threshold ?? 2));
  const [received,setReceived]=useState('');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const canMove=numeric(received) && Number(received)>0 && numeric(making) && numeric(ready) && Number(received)<=Number(making) && Number(ready)+Number(received)<=100000;
  return <div className="confirm-layer"><form className="confirm-card inventory-editor" role="dialog" aria-modal="true" aria-label="تعديل كميات الصنف"
    onKeyDown={event => {
      if (event.key === 'Escape' && !saving) { event.preventDefault(); event.stopPropagation(); onClose(); }
      if (event.key !== 'Tab') return;
      const enabled = [...event.currentTarget.querySelectorAll<HTMLElement>('input:not(:disabled),button:not(:disabled)')];
      const first=enabled[0], last=enabled.at(-1);
      if (event.shiftKey && event.target === first && last) {event.preventDefault();last.focus();}
      else if (!event.shiftKey && event.target === last && first) {event.preventDefault();first.focus();}
    }}
    onSubmit={async event => {
      event.preventDefault();
      if(saving || ![ready,making,threshold].every(numeric)) return;
      setSaving(true);setError('');
      try {onSaved(await api<StockRow>('saveStock',{stock:{productId:item.productId,variantId:item.variantId,ready:Number(ready),making:Number(making),threshold:Number(threshold),version:entry?.version || ''}}));}
      catch(err){setError(err instanceof Error ? err.message : 'تعذر حفظ الكميات.');}
      finally{setSaving(false);}
    }}>
    <h2>{item.name} · <bdi>{item.sku}</bdi></h2>
    {!entry&&<small>أدخل عدد القطع الجاهزة فعليًا، واكتب 0 إذا لم تتوفر قطع.</small>}
    <label className="field">جاهز للبيع<input autoFocus type="number" inputMode="numeric" min="0" max="100000" required value={ready} onChange={e=>setReady(e.target.value)} /></label>
    <label className="field">قيد التصنيع<input type="number" inputMode="numeric" min="0" max="100000" required value={making} onChange={e=>setMaking(e.target.value)} /></label>
    <label className="field">نبّه عند هذا العدد من الجاهز<input type="number" inputMode="numeric" min="0" max="100000" required value={threshold} onChange={e=>setThreshold(e.target.value)} /></label>
    <div className="inventory-move"><label className="field">استلام دفعة من التصنيع<input type="number" inputMode="numeric" min="1" max="100000" value={received} onChange={e=>setReceived(e.target.value)} /></label>
      <button type="button" className="btn ghost" disabled={!canMove || saving} onClick={()=>{setReady(String(Number(ready)+Number(received)));setMaking(String(Number(making)-Number(received)));setReceived('');}}>انقل للجاهز</button></div>
    <small>الحفظ يحدّث عدّ ركن فقط.</small>
    {error && <p role="alert">{error} لو حصل تعديل من شاشة ثانية، سكّر النافذة وحدّث القائمة.</p>}
    <div className="confirm-actions"><button type="button" className="btn ghost" disabled={saving} onClick={onClose}>إغلاق</button><button className="btn primary" disabled={saving || ![ready,making,threshold].every(numeric) || Boolean(received)}>{saving?'جاري الحفظ…':'حفظ الكميات'}</button></div>
  </form></div>;
}
