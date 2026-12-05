import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, CircleAlert, Factory, Layers3, RefreshCw, Search } from 'lucide-react';
import { stockKey, stockStatus, type StockRow } from '../../shared/inventory.mjs';
import { api, type WarehouseProduct } from './api';
import './inventory.css';

type CatalogRow = { productId: string; variantId: string; name: string; sku: string; attributes: string; active: boolean };
type Filter = 'all' | 'ready' | 'making' | 'low' | 'untracked';
const labels = { untracked: 'غير مسجّل', empty: 'نفد الجاهز', low: 'الجاهز قليل', ready: 'متوفر' };
const dateTime = new Intl.DateTimeFormat('ar-LY', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Tripoli' });
const numeric = (value: string) => value !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 100000;

export default function InventoryPage({ editable }: { editable: boolean }) {
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [stock, setStock] = useState<StockRow[]>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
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
  useEffect(() => { void refresh(); }, []);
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
  const unknown = active.filter(({ status }) => status === 'untracked').length;
  const needle = query.trim().toLowerCase();
  const visible = inventory.filter(({ item, row, status }) =>
    [item.name,item.sku,item.attributes].join(' ').toLowerCase().includes(needle) &&
    (filter === 'all' || item.active && (filter === 'ready' && Boolean(row?.ready) || filter === 'making' && Boolean(row?.making) ||
      filter === 'low' && (status === 'low' || status === 'empty') || filter === 'untracked' && status === 'untracked')));
  const maximum = Math.max(1, ...visible.map(({ row }) => (row?.ready || 0) + (row?.making || 0)));
  const cards = [
    { key:'ready', icon:Box, name:'جاهز للبيع', value:ready, unit:'وحدة' },
    { key:'making', icon:Factory, name:'قيد التصنيع', value:making, unit:'وحدة' },
    { key:'low', icon:CircleAlert, name:'جاهز قليل أو نافد', value:low, unit:'صنف' },
    { key:'untracked', icon:Layers3, name:'كميته غير مسجّلة', value:unknown, unit:'صنف' },
  ] as const;
  const editing = editor ? inventory.find(({ item }) => item === editor || item.productId === editor.productId && item.variantId === editor.variantId) : undefined;
  return <div className="inventory-page">
    <header className="inventory-hero"><div><span>ركن · المخزون والتصنيع</span><h1>شن جاهز، وشن في الورشة؟</h1><p>تابع الكميات حسب الصنف، واضغط على أي بطاقة لتصفية القائمة.</p></div>
      <button type="button" className="btn ghost" onClick={() => void refresh()} disabled={loading}><RefreshCw size={17} /> تحديث</button></header>
    {error && <div className="notice attention" role="alert"><CircleAlert size={18} /><span>{error}{stock && ' المعروض هو آخر تحديث ناجح.'}</span></div>}
    {loading && !stock && <p role="status">جاري تحميل الكتالوج والكميات…</p>}
    {stock && <>
      <div className="inventory-cards" aria-label="ملخص الأصناف النشطة">
        {cards.map(({ key,icon:Icon,name,value,unit }) => <button type="button" key={key} aria-pressed={filter === key}
          onClick={() => setFilter(filter === key ? 'all' : key)}><Icon size={20} aria-hidden="true" /><span>{name}</span><strong>{value} <small>{unit}</small></strong></button>)}
      </div>
      <section className="inventory-board panel" aria-labelledby="stock-heading">
        <div className="inventory-board-head"><div><h2 id="stock-heading">الكميات حسب الصنف</h2><p>قيد التصنيع لا يُحسب جاهزًا للبيع. العدّ يدوي ولا يُخصم تلقائيًا من الطلبيات.</p></div>
          <label className="search"><Search size={17} aria-hidden="true" /><input aria-label="ابحث في المخزون" type="search" placeholder="اسم المنتج أو كود الصنف" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
        <div className="inventory-legend"><span><i /> جاهز</span><span><i /> قيد التصنيع</span><button type="button" className="btn ghost" onClick={() => { setQuery('');setFilter('all'); }} disabled={filter === 'all' && !query}>عرض الكل</button></div>
        <div className="inventory-rows">{visible.length === 0 && <p role="status">ما فيش أصناف مطابقة.</p>}
          {visible.map(({ item, key, row, status }) => <article key={key} className="inventory-row">
            <div><h3>{item.name}</h3><p><bdi>{item.sku}</bdi>{item.attributes ? ' · ' + item.attributes : ''}</p><span className={'inventory-state '+status}>{item.active ? labels[status] : 'غير متاح للطلب في درب السبيل'}</span></div>
            <div className="inventory-data">
              {row ? <><div className="inventory-bar" aria-hidden="true"><i style={{width: 100 * row.ready / maximum + '%'}} /><i style={{width: 100 * row.making / maximum + '%'}} /></div>
                <small>جاهز: <b>{row.ready}</b> · قيد التصنيع: <b>{row.making}</b></small><small>آخر تحديث: {dateTime.format(new Date(row.updatedAt))}</small></> : <small>الكميات غير مسجّلة. هذا لا يعني أن المخزون صفر.</small>}
            </div>
            {editable && <button type="button" className="btn ghost" aria-label={(row ? 'تعديل ' : 'إضافة كمية ') + item.name + ' ' + item.sku} onClick={(event) => {returnFocus.current=event.currentTarget;setChange('');setEditor(item);}}>{row ? 'تعديل الكمية' : 'إضافة كمية'}</button>}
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
  const [ready,setReady]=useState(String(entry?.ready ?? 0));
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
    <label className="field">جاهز للبيع<input autoFocus type="number" inputMode="numeric" min="0" max="100000" required value={ready} onChange={e=>setReady(e.target.value)} /></label>
    <label className="field">قيد التصنيع<input type="number" inputMode="numeric" min="0" max="100000" required value={making} onChange={e=>setMaking(e.target.value)} /></label>
    <label className="field">نبّه عند هذا العدد من الجاهز<input type="number" inputMode="numeric" min="0" max="100000" required value={threshold} onChange={e=>setThreshold(e.target.value)} /></label>
    <div className="inventory-move"><label className="field">استلام دفعة من التصنيع<input type="number" inputMode="numeric" min="1" max="100000" value={received} onChange={e=>setReceived(e.target.value)} /></label>
      <button type="button" className="btn ghost" disabled={!canMove || saving} onClick={()=>{setReady(String(Number(ready)+Number(received)));setMaking(String(Number(making)-Number(received)));setReceived('');}}>انقل للجاهز</button></div>
    <small>اضغط حفظ الكميات لاعتماد التغييرات.</small>
    {error && <p role="alert">{error} لو حصل تعديل من شاشة ثانية، سكّر النافذة وحدّث القائمة.</p>}
    <div className="confirm-actions"><button type="button" className="btn ghost" disabled={saving} onClick={onClose}>إغلاق</button><button className="btn primary" disabled={saving || ![ready,making,threshold].every(numeric) || Boolean(received)}>{saving?'جاري الحفظ…':'حفظ الكميات'}</button></div>
  </form></div>;
}
