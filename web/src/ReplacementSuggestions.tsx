import { useState } from 'react';
import { ArrowLeft, Check, ChevronDown, CircleAlert, MapPin, RefreshCw, Search, Truck } from 'lucide-react';
import { api, orderNumber, type Order } from './api';
import type { ReplacementSuggestion } from './replacement-orders.mjs';
import { redirectText, singleCodeInquiry } from '../../shared/parcel-redirect.mjs';
import { localPhone } from '../../shared/phone.mjs';
import CopyButton from './CopyButton';
import './parcel-routing.css';

type Route = 'all' | 'local' | 'other';
const routeLabels = { all: 'الكل', local: 'نفس المدينة', other: 'مدينة أخرى' };
const routes: Route[] = ['all', 'local', 'other'];

function normalise(value: string) {
  return value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16))
    .toLowerCase().replace(/[\s()+-]/g, '');
}

function matchesSearch(order: Order, query: string) {
  if (!query) return true;
  const phones = [order.phone, ...(order.additionalPhones || [])];
  return [orderNumber(order), order.city, order.area, order.customer, order.shipmentReference,
    ...phones, ...phones.map(localPhone)].some(value => value && normalise(value).includes(query));
}

type RouteCardProps = { source: Order; match: ReplacementSuggestion; onOpen: (order: Order) => void };

function RouteCard({ source, match, onOpen }: RouteCardProps) {
  const { order: target, sameCity } = match;
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'error'>('idle');
  const [error, setError] = useState('');
  const message = redirectText(source, target);
  const missingNewCode = !String(target.shipmentReference||"").trim();
  const inquiry = singleCodeInquiry(source,target);

  async function check() {
    if (!message || state === 'busy') return;
    setState('busy');
    try {
      const result = await api<{ message: string }>('checkRedirect', { id: source.id, targetId: target.id });
      if (result.message !== message) throw Error('تغيّرت بيانات الطلبيات. حدّث القائمة.');
      setState('ok');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذّر التحقق من الشحنتين');
      setState('error');
    }
  }

  return <article className="routing-card" aria-label={`طلب ${orderNumber(target)}، ${target.customer}`}>
    <div className="routing-customer">
      <div><strong>{target.customer}</strong>
        <small><MapPin size={14} aria-hidden="true" />{[target.city, target.area !== target.city && target.area].filter(Boolean).join('، ')}</small>
      </div>
      <span className={sameCity ? 'is-local' : ''}>{sameCity ? routeLabels.local : routeLabels.other}</span>
    </div>
    <div className="routing-codes">
      <div><span>الشحنة الملغاة</span><bdi dir="ltr">{source.shipmentReference || '—'}</bdi><small>{source.city}</small></div>
      <ArrowLeft size={17} aria-hidden="true" />
      <div><span>الشحنة الجديدة</span><bdi dir="ltr">{target.shipmentReference || '—'}</bdi><small>{target.city}</small></div>
    </div>
    {message ? <>
      <button type="button" className="routing-verify" disabled={state === 'busy'} onClick={check}>
        <RefreshCw className={state === 'busy' ? 'spin' : ''} size={16} aria-hidden="true" />
        {state === 'busy' ? 'جارٍ التحقق…' : state === 'idle' ? 'تحقّق من الشحنتين في درب السبيل' : 'إعادة التحقق'}
      </button>
      {state === 'ok' && <small className="routing-note verified" role="status"><Check size={16} aria-hidden="true" />
        تطابقت الأكواد والمدن والحالات. ما زال التوجيه يحتاج تأكيد الدعم.</small>}
      {state === 'error' && <small className="routing-note problem" role="alert"><CircleAlert size={16} aria-hidden="true" />{error}</small>}
      {state === 'idle' && <small>الأكواد حسب آخر مزامنة في ركن.</small>}
      {(state === 'ok' || state === 'idle') && <>
        <details><summary>معاينة رسالة الدعم<ChevronDown size={16} aria-hidden="true" /></summary><p dir="rtl">{message}</p></details>
        <CopyButton caption="نسخ رسالة دعم درب السبيل" label="رسالة دعم درب السبيل" value={message} />
      </>}
    </> : <small className="routing-note"><CircleAlert size={16} aria-hidden="true" />
      {missingNewCode && sameCity && source.shipmentReference?.trim()
        ? 'المستلم في نفس المدينة وطلبه بلا كود شحنة. تواصل مع الدعم بكود الشحنة الملغاة واسأل عن تغيير المستلم على نفس الطرد. لا تنشئ شحنة جديدة.'
        : missingNewCode && !sameCity
          ? 'يلزم كود الشحنة الجديدة لنقل الطرد بين مدينتين. راجع درب السبيل قبل تجهيز الطرد.'
          : 'يلزم كودان مختلفان من درب السبيل ومدينة لكل شحنة. راجع البيانات أولًا.'}
    </small>}
    {inquiry&&<><details><summary>معاينة الاستفسار<ChevronDown size={16}/></summary><p dir="rtl">{inquiry}</p></details>
     <CopyButton caption="نسخ استفسار بنفس الكود" label="استفسار بنفس الكود" value={inquiry}/></>}
    <button type="button" className="routing-open" onClick={() => onOpen(target)}>
      فتح الطلب المطابق <bdi dir="ltr">{orderNumber(target)}</bdi><ArrowLeft size={15} aria-hidden="true" />
    </button>
  </article>;
}

export default function ReplacementSuggestions({ source, suggestions, onOpen }: {
  source: Order; suggestions: ReplacementSuggestion[]; onOpen: (order: Order) => void;
}) {
  const [query, setQuery] = useState('');
  const [route, setRoute] = useState<Route>('all');
  const needle = normalise(query);
  const searched = suggestions.filter(({ order }) => matchesSearch(order, needle));
  const localCount = searched.filter(match => match.sameCity).length;
  const counts = { all: searched.length, local: localCount, other: searched.length - localCount };
  const matches = searched.filter(match => route === 'all' || match.sameCity === (route === 'local'))
    .sort((a,b) => Number(b.sameCity) - Number(a.sameCity) || Number(b.existingShipment) - Number(a.existingShipment));

  return <section id="parcel-matches" className="detail-section parcel-matches" aria-label="إعادة توجيه الطرد">
    <h3><Truck size={19} aria-hidden="true" />إعادة توجيه الطرد</h3>
    <p>نطابق المنتجات والمقاسات والكميات مع طلبيات زبائن آخرين. دعم درب السبيل يتولّى التوجيه، والنسخ وحده لا يغيّر الشحنة.</p>
    {!suggestions.length ? <p className="routing-empty">لا توجد طلبية منتظرة مطابقة ضمن طلباتك.</p> : <>
      <nav aria-label="مدينة المستلم">{routes.map(key => <button key={key} type="button"
        aria-pressed={key === route} onClick={() => setRoute(key)}>
        {routeLabels[key]} <b>{counts[key]}</b>
      </button>)}</nav>
      <label className="routing-search"><Search size={17} aria-hidden="true" />
        <input type="search" value={query} aria-label="بحث في الطلبيات المطابقة" onChange={e => setQuery(e.target.value)} placeholder="اسم، رقم، مدينة أو كود" />
      </label>
      <span className="sr-only" role="status">عدد النتائج {matches.length}</span>
      {!matches.length && <div className="routing-empty">لا توجد نتيجة مطابقة.
        <button type="button" className="routing-open" onClick={() => { setQuery(''); setRoute('all'); }}>عرض كل الطلبيات المطابقة</button>
      </div>}
      {matches.map(match => <RouteCard key={[source.id, source.updatedAt, match.order.id, match.order.updatedAt].join(':')}
        source={source} match={match} onOpen={onOpen} />)}
    </>}
  </section>;
}
