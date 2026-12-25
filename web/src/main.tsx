import {BankContext,BankEditor,Payments} from './Payments';
import CallLog from './CallLog';

import { clearDrafts, saveDraft } from './intake';
import { canCorrectShipment } from '../../shared/shipment-recovery.mjs';
import { canAgentDeletePendingShipment, canAgentTrashOrder } from '../../shared/order-trash.mjs';
import {RowMessage} from './OrderMessages';
import {stageNames} from '../../shared/shipment-stage.mjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Rows3, Rows4, ArrowDown, ArrowUp, ArrowUpDown, ArrowDownLeft, ArrowLeft, ArrowUpLeft, Bell, Box, Check, CheckCheck, ChevronLeft,
  SlidersHorizontal, CircleAlert, ClipboardList, Clock3, CreditCard, Download, House, ListTodo,
  LockKeyhole, LogOut, MapPin, Menu, MessageCircle, PackageCheck, Phone, Plus, RefreshCw, Search, Warehouse,
  Send, Settings2, ShieldCheck, Truck, Users, Wallet, X,
} from 'lucide-react';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-700.css';
import './style.css';
import './aurora-theme.css';
import './rukn-theme.css';
import './wallet.css';
import './sms.css';
import './studio-theme.css';
import './rukn-motion.css';
import Reservations,{todayLY} from './Reservations';
import type {Reservation} from './api';
import OrderForm from './OrderForm';
import TrashDialog from './TrashDialog';
import InventoryPage from './InventoryPage';
import ActivityChart from './ActivityChart';
import ParcelTrace from './ParcelTrace';
import { CarrierDesk } from './CarrierDesk';
import CopyButton from './CopyButton';
import NotificationsPanel from './NotificationsPanel';
import DailyReviewPanel from './DailyReviewPanel';
import ActionQueuePage from './ActionQueuePage';
import { replacementDraft } from './return-replacement';
import { canReplaceReturnedOrder } from '../../shared/return-replacement.mjs';
import ReplacementSuggestions from './ReplacementSuggestions';
import { buildReplacementSuggestions, type ReplacementSuggestion } from './replacement-orders.mjs';
import OrderFollowUp from './OrderFollowUp';
import { buildActionQueue } from './action-queue.mjs';
import ReviewDesk from './ReviewDesk';
import TeamPage from './TeamPage';
import AgentSettingsPage from './AgentSettingsPage';
import WalletPage from './WalletPage';
import SmsPanel, { smsFailureText } from './SmsPanel';
import StickerLink from './StickerLink';
import CustomerHistoryPanel from './CustomerHistoryPanel';
import CancellationReasonEditor from './CancellationReasonEditor';
import { exportOrdersCsv } from './order-export.mjs';
import { blankScope, codeList, displayStage, type DisplayStage, narrowOrders, dashboardMetrics, filterOrders, sortOrders, weeklyOrderActivity, type OrderSort } from './order-view';
import { ApiError, api, getActingAsAgent, login, loginAgent, logout, money, orderNumber, orderTotal, session, setActingAsAgent, type Actor, type AgentSummary, type Bootstrap, type NotificationRecord, type Order, type OrderInput, type OrderStatus, type Package, type Settings, type ShippingPulse } from './api';
import { localPhone } from '../../shared/phone.mjs';
import './rukn-sand.css';
import './rukn-rhythm.css';
import './rukn-workbench.css';
import OrderDesk,{CodeResults,DeskFilters} from './OrderDesk';
import { Collections } from './Operations';
import './atelier.css';
import {ManagerPanel,Label,PrintOptions} from './Dispatch';
import {carrierLabel} from './carrier-label.mjs';
import './dispatch.css';
import './focus.css';
import './service-desk.css';
import './route.css';
import './order-desk.css';
import './desktop.css';
import StudioMark from './StudioMark';
import './workspace.css';

type View = 'overview' | 'attention' | 'orders' | 'shipping' | 'inventory' | 'wallet' | 'team' | 'settings';
const navigation = {
  overview: { icon: House, label: 'نظرة عامة', short: 'الرئيسية' },
  orders: { icon: ClipboardList, label: 'الطلبات', short: 'الطلبات' },
  attention: { icon: ListTodo, label: 'المتابعة', short: 'المتابعة' },
  shipping: { icon: Truck, label: 'الشحن والتوصيل', short: 'الشحن' },
  inventory: { icon: Warehouse, label: 'المخزون والتصنيع', short: 'المخزون' },
  team: { icon: Users, label: 'الفريق والمندوبات', short: 'الفريق' },
  wallet: { icon: Wallet, label: 'محفظتي', short: 'محفظتي' },
  settings: { icon: Settings2, label: 'الإعدادات', short: 'الإعدادات' },
} satisfies Record<View, { icon: typeof Box; label: string; short: string }>;

const stageLabels=stageNames;
const stageGroups=[
 ['التجهيز والشحن',['creating','confirmed','booked','processing','on_way']],
 ['متابعة الزبون',['postponed','delivery_failed','attention']],
 ['الرجوع والإلغاء',['returning','returned','cancelled','released']],
 ['التسليم',['delivered']]
] as const;
const dateFormat = new Intl.DateTimeFormat('ar-LY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone:'Africa/Tripoli' });
const shortDate = (value:string) => Number.isFinite(Date.parse(value)) ? dateFormat.format(Date.parse(value)) : '—';
const emptyBootstrap = (actor: Actor = { role: 'admin', id: 'admin', name: 'المدير' }): Bootstrap => ({
  actor, orders: [], settings: { serviceId: '', autoMessages: true },
  resalaConfigured: false, notifications: [], vapidPublicKey: '', agents: [],
  commission: { assigned: 0, delivered: 0, earned: 0, paid: 0, due: 0 },
  walletEntries: [], payoutProfile: null, payoutRequests: [], finance: null, dailyReviewDate: '', dailyReviewedIds: [],
});

function IconBox({ icon: Icon, tone = 'teal' }: { icon: typeof Box; tone?: string }) { return <span className={`icon-box ${tone}`}><Icon size={20} strokeWidth={1.8} /></span>; }
function Status({value,carrier}:{value:OrderStatus;carrier?:string}){
 const stage=displayStage({status:value,darbStatus:carrier});
 return <span className={`status status-${stage}`}><i/>{stageNames[stage]}</span>;
}

function Empty({ title, description, onClick }: { title: string; description: string; onClick?: () => void }) { return <div className="empty"><div className="empty-art"><ClipboardList size={31} /></div><h3>{title}</h3><p>{description}</p>{onClick && <button className="btn primary" onClick={onClick}><Plus size={18} /> إضافة طلب</button>}</div>; }

function App() {
  const today = new Intl.DateTimeFormat('ar-LY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tripoli' }).format(new Date());
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [actingAs, setActingAs] = useState(() => getActingAsAgent());
  const [authError, setAuthError] = useState('');
  const [data, setData] = useState<Bootstrap>(() => emptyBootstrap());
  const [view, setView] = useState<View>('overview');
  const [selected, setSelected] = useState<Order | null>(null);
  const [editing, setEditing] = useState<Order | null>(null);
  const [trash, setTrash] = useState<Order[] | null>(null);
  const [customerHistoryOpen, setCustomerHistoryOpen] = useState(false);
  const [booking,setBooking]=useState<{row:Reservation;send:boolean}|null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [replacementSource, setReplacementSource] = useState<Order | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);
  const closeMenu = () => { setMenuOpen(false); menuTriggerRef.current?.focus(); };
  useEffect(() => {
    const menu = mobileMenuRef.current;
    if (menuOpen) (menu?.querySelector<HTMLElement>('[aria-current="page"]') || menu?.querySelector<HTMLElement>('.side-nav button'))?.focus();
  }, [menuOpen]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [phoneEnabled, setPhoneEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [scope,setScope]=useState(blankScope);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | DisplayStage>('all');
  const [sort, setSort] = useState<OrderSort>('newest');
  const [dense,setDense]=useState(()=>{try{return localStorage.getItem('rukn:compact-rows')==='1'}catch{return false}});
  const [visibleLimit, setVisibleLimit] = useState(30);
  const [labelSize,setLabelSize]=useState('a4');
  const [batchMode, setBatchMode] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(() => new Set());
  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusSearchAfterNavigation = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const refreshRequest = useRef(0);
  const knownNotificationIds = useRef(new Set<string>());
  const shippingRevision = useRef('');

  const refresh = async () => {
    const requestId = ++refreshRequest.current;
    setRefreshing(true);
    try {
      const next = await api<Bootstrap>('bootstrap');
      if (requestId === refreshRequest.current) {
        knownNotificationIds.current = new Set(next.notifications.map((item) => item.id));
        shippingRevision.current = next.shippingRevision || '';
        setData(next);
        setSyncError('');
        setLastSyncedAt(new Date());
      }
      return next;
    } catch (error) {
      if (requestId === refreshRequest.current) {
        if (error instanceof ApiError && error.status === 401) {
          clearSessionData();
        } else {
          setSyncError(error instanceof Error ? error.message : 'تعذر تحديث الطلبات.');
        }
      }
      throw error;
    } finally {
      if (requestId === refreshRequest.current) setRefreshing(false);
    }
  };
  function clearSessionData() {
    clearDrafts();
    setActingAsAgent('');
    setActingAs('');
    refreshRequest.current += 1;
    knownNotificationIds.current.clear();
    shippingRevision.current = '';
    setData(emptyBootstrap());
    setLastSyncedAt(null);
    setSyncError('');
    setSelected(null);
    setEditing(null);
    setTrash(null);
    setCustomerHistoryOpen(false);
    setBooking(null); setFormOpen(false); setReplacementSource(null);
    setMenuOpen(false);
    setNotificationsOpen(false);
    setPhoneEnabled(false);
    setToast('');
    setQuery(''); setScope(blankScope);
    setFilter('all');
    setVisibleLimit(30);
    setBatchMode(false);
    setSelectedOrderIds(new Set());
    setRefreshing(false);
    setBusy(false);
    setAuthenticated(false);
  }
  async function checkSession() {
    setAuthError('');
    try {
      const actor = await session();
      setAuthenticated(Boolean(actor));
      if (actor) {
        setData(emptyBootstrap(actor));
        setLastSyncedAt(null);
        void refresh().catch(() => {});
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'تعذر التحقق من الجلسة.');
    }
  }
  useEffect(() => { void checkSession(); }, []);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 5000); return () => window.clearTimeout(timer); }, [toast]);
  useEffect(() => { if (!authenticated) return; const timer = window.setInterval(() => refresh().catch(() => {}), 5 * 60_000); return () => window.clearInterval(timer); }, [authenticated]);
  useEffect(() => {
    if (!authenticated || !lastSyncedAt) return;
    const actorId = data.actor.id;
    let cancelled = false;
    let polling = false;
    const pollNotifications = async () => {
      if (polling || document.visibilityState !== 'visible') return;
      polling = true;
      try {
        const generation = refreshRequest.current;
        const pulse = await api<ShippingPulse>('shippingPulse');
        if (cancelled || generation !== refreshRequest.current) return;
        const items = pulse.notifications;
        const unseen = items.filter((item) => !knownNotificationIds.current.has(item.id));
        knownNotificationIds.current = new Set(items.map((item) => item.id));
        setData((current) => current.actor.id === actorId ? { ...current, notifications: items, shippingReport: pulse.shippingReport } : current);
        if (unseen.length) setToast(unseen.length === 1 ? unseen[0].title : `${unseen.length} إشعارات جديدة في ركن`);
        if (pulse.shippingRevision !== shippingRevision.current) await refresh();
      } catch { /* The next poll or full refresh will retry. */ }
      finally { polling = false; }
    };
    const timer = window.setInterval(() => { void pollNotifications(); }, 15_000);
    const onVisible = () => { if (document.visibilityState === 'visible') void pollNotifications(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [authenticated, Boolean(lastSyncedAt), data.actor.id]);
  useEffect(() => {
    if (!authenticated) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible' && (!lastSyncedAt || Date.now() - lastSyncedAt.getTime() >= 5 * 60_000)) {
        void refresh().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [authenticated, lastSyncedAt]);
  const phoneSupported = !actingAs && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window && Boolean(data.vapidPublicKey);
  useEffect(() => {
    if (!authenticated || !phoneSupported) return;
    let cancelled = false;
    void navigator.serviceWorker.ready.then((registration) => registration.pushManager.getSubscription()).then(async (subscription) => {
      if (cancelled) return;
      if (!subscription || Notification.permission !== 'granted') { setPhoneEnabled(false); return; }
      try {
        await api('savePushSubscription', { subscription: subscription.toJSON() });
        if (!cancelled) setPhoneEnabled(true);
      } catch {
        if (!cancelled) { setPhoneEnabled(false); setToast('تعذر ربط إشعارات هذا الهاتف. افتح الإشعارات واضغط إصلاح الربط.'); }
      }
    }).catch(() => { if (!cancelled) setPhoneEnabled(false); });
    return () => { cancelled = true; };
  }, [authenticated, data.actor.id, phoneSupported]);
  useEffect(() => {
    if(!authenticated || !lastSyncedAt || new URLSearchParams(location.search).get('notifications')!=='1')return;
    const notice=data.notifications.find(n=>n.id===location.hash.slice(1));
    window.history.replaceState(null,'',location.pathname);
    const order=notice?.orderId&&data.orders.find(o=>o.id===notice.orderId);
    if(order)setSelected(order);
    else if(notice?.kind==='stock_alert'&&data.actor.role==='admin')setView('inventory');
    else if(notice?.kind.startsWith('payout_'))setView(data.actor.role==='admin'?'team':'wallet');
    else {setNotificationsOpen(true);return;}
    if(notice)void markRead(notice).catch(()=>setToast('تعذّر تسجيل قراءة الإشعار.'));
  }, [authenticated,lastSyncedAt]);
  useEffect(() => { if (selected) setSelected(data.orders.find((o) => o.id === selected.id) || null); }, [data.orders]);
  useEffect(() => { setVisibleLimit(30); }, [filter, query, sort, view, scope]);
  useEffect(() => {
    if (view === 'orders' && lastSyncedAt && focusSearchAfterNavigation.current) {
      searchInputRef.current?.focus();
      focusSearchAfterNavigation.current = false;
    }
  }, [view, lastSyncedAt]);
  useEffect(() => {
    if (!authenticated) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const isTyping = target instanceof HTMLElement &&
        (target.matches('input,textarea,select') || target.isContentEditable);
      const commandSearch = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      if ((commandSearch || (event.key === '/' && !isTyping && !event.ctrlKey && !event.metaKey)) &&
          !formOpen && !selected && !editing && !trash && !notificationsOpen) {
        event.preventDefault();
        if (view === 'orders') searchInputRef.current?.focus();
        else {
          focusSearchAfterNavigation.current = true;
          setView('orders');
          setMenuOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authenticated, formOpen, selected, editing, trash, notificationsOpen, view]);

  useEffect(() => {
    if (!authenticated) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (editing) setEditing(null);
      else if (trash) setTrash(null);
      else if (notificationsOpen) setNotificationsOpen(false);
      else if (selected) setSelected(null);
      else if (menuOpen) { setMenuOpen(false); menuTriggerRef.current?.focus(); }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [authenticated, editing, trash, notificationsOpen, selected, menuOpen]);

  const metrics = useMemo(() => dashboardMetrics(data.orders), [data.orders]);
  const recentOrders=useMemo(()=>sortOrders(data.orders,'newest').slice(0,5),[data.orders]);
  const cityTotals=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const order of narrowOrders(data.orders,{...blankScope,active:true})){
      if(order.city) counts.set(order.city,(counts.get(order.city)||0)+1);
    }
    return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ar')).slice(0,5);
  },[data.orders]);
  const statusCounts = useMemo(() => data.orders.reduce((counts, order) => {
    counts[displayStage(order)] = (counts[displayStage(order)] || 0) + 1;
    return counts;
  }, {} as Partial<Record<DisplayStage, number>>), [data.orders]);
  const smsCreditFailures = data.orders.filter((order) => (order.confirmationSms === 'failed' && order.confirmationSmsError === 'InsufficientCredit') || (order.onWaySms === 'failed' && order.onWaySmsError === 'InsufficientCredit')).length;
  const uncertainSmsCount = data.orders.filter((order) => order.confirmationSms === 'unknown' || order.onWaySms === 'unknown').length;
  const weeklyActivity = useMemo(() => weeklyOrderActivity(data.orders), [data.orders,today]);
  useEffect(()=>{
    if(!authenticated||!lastSyncedAt)return;
    const jump=()=>{
      const code=location.hash.match(/^#order=([A-Z]{2}\d{3}|\d{12})$/)?.[1];
      if(!code)return;
      const found=data.orders.find(o=>orderNumber(o)===code);
      history.replaceState(null,'',location.pathname);
      if(found)setSelected(found);else setToast('الطلب غير متاح لهذا الحساب.');
    };
    jump();window.addEventListener('hashchange',jump);
    return ()=>window.removeEventListener('hashchange',jump);
  },[authenticated,lastSyncedAt,data.orders]);
  const cities=useMemo(()=>Array.from(new Set(data.orders.map(o=>o.city).filter(Boolean))).sort((a,b)=>a.localeCompare(b,'ar')), [data.orders]);
  const scoped=useMemo(()=>narrowOrders(filterOrders(data.orders,'all',query),scope),[data.orders,query,scope,lastSyncedAt]);
  useEffect(()=>{setScope(blankScope);setFilter('all');setQuery('');setSelectedOrderIds(new Set());setBatchMode(false)},[data.actor.id]);
  const visible = useMemo(() => sortOrders(scoped.filter(o=>filter==='all'||displayStage(o)===filter),sort),[scoped,filter,sort]);
  const stageOptions = (Object.keys(stageLabels) as DisplayStage[]).map(key=>({
    key,label:stageLabels[key],count:scoped.filter(o=>displayStage(o)===key).length,
  })).filter(({key,count})=>count||key===filter);
  const hasFilters=Boolean(query.trim() || filter!=='all' || Object.values(scope).some(Boolean));
  const shippingOrders = useMemo(() => sortOrders(filterOrders(data.orders.filter((o) => o.shipmentReference), 'all', query), sort), [data.orders, query, sort]);
  const batchOrders = useMemo(() => visible.filter(order=>selectedOrderIds.has(order.id)), [visible, selectedOrderIds]);
  const unreadNotifications = data.notifications.filter((item) => !item.readAt).length;

  async function enablePhoneNotifications() {
    if (!phoneSupported) { setToast('المتصفح الحالي لا يدعم إشعارات الهاتف.'); return; }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('اسمحي بإشعارات ركن من إعدادات المتصفح أولًا.');
      const key = data.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/');
      const publicKey = Uint8Array.from(atob(key.padEnd(Math.ceil(key.length / 4) * 4, '=')), (character) => character.charCodeAt(0));
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
      try { await api('savePushSubscription', { subscription: subscription.toJSON() }); }
      catch (error) { if (!existing) await subscription.unsubscribe(); throw error; }
      setPhoneEnabled(true);
      setToast('إشعارات الهاتف مفعّلة.');
    } catch (error) { setToast(error instanceof Error ? error.message : 'تعذر تفعيل إشعارات الهاتف.'); }
    finally { setBusy(false); }
  }
  async function disablePhoneNotifications() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        try { await api('removePushSubscription', { endpoint: subscription.endpoint }); }
        catch { /* Unsubscribe this device even when the server is unavailable. */ }
        await subscription.unsubscribe();
      }
      setPhoneEnabled(false);
      setToast('تم إيقاف إشعارات الهاتف على هذا الجهاز.');
    } catch (error) { setToast(error instanceof Error ? error.message : 'تعذر إيقاف إشعارات الهاتف.'); }
    finally { setBusy(false); }
  }
  async function repairPhoneNotifications() {
    if (!phoneSupported) { setToast('المتصفح الحالي لا يدعم إشعارات الهاتف.'); return; }
    setBusy(true);
    try {
      if (Notification.permission !== 'granted') throw new Error('اسمحي بإشعارات ركن من إعدادات الهاتف والمتصفح أولًا.');
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        await api('removePushSubscription', { endpoint: existing.endpoint });
        await existing.unsubscribe();
      }
      const key = data.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/');
      const publicKey = Uint8Array.from(atob(key.padEnd(Math.ceil(key.length / 4) * 4, '=')), (character) => character.charCodeAt(0));
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
      try { await api('savePushSubscription', { subscription: subscription.toJSON() }); }
      catch (error) { await subscription.unsubscribe(); throw error; }
      setPhoneEnabled(true);
      setToast('تجدد ربط الهاتف. اضغطي اختبار بعد 15 ثانية للتأكد.');
    } catch (error) {
      setPhoneEnabled(false);
      setToast(error instanceof Error ? error.message : 'تعذر إصلاح إشعارات الهاتف.');
    } finally { setBusy(false); }
  }
  async function testPhoneNotifications() {
    setBusy(true);
    try {
      const result = await api<{ scheduled?: boolean; devices: number; accepted?: number }>('testPhonePush');
      if (!result.devices) setToast('هذا الجهاز غير مسجّل لإشعارات الهاتف. فعّلها مجددًا.');
      else if (result.scheduled) setToast('اختبار بعد 15 ثانية: أقفل ركن الآن وتابع إشعارات الهاتف.');
      else setToast(result.accepted ? 'قُبل إشعار الاختبار من خدمة الهاتف.' : 'تعذّر إرسال الاختبار؛ أعد تفعيل الإشعارات.');
    } catch (error) { setToast(error instanceof Error ? error.message : 'تعذر اختبار إشعارات الهاتف.'); }
    finally { setBusy(false); }
  }
  async function markRead(item: NotificationRecord) {
    if (item.readAt) return;
    try {
      const updated = await api<NotificationRecord>('markNotificationRead', { id: item.id });
      setData((current) => ({ ...current, notifications: current.notifications.map((row) => row.id === item.id ? updated : row) }));
    } catch (error) { setToast(error instanceof Error ? error.message : 'تعذر تحديث الإشعار.'); }
  }

  async function action<T>(task: () => Promise<T>, success?: string) {
    setBusy(true);
    try {
      const result = await task();
      let refreshed = true;
      try { await refresh(); } catch { refreshed = false; }
      if (!refreshed) setToast('تم تنفيذ العملية، لكن القائمة لم تتحدّث. استخدم زر التحديث للتحقق من النتيجة.');
      else if (success) setToast(success);
      return result;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) clearSessionData();
      else setToast(error instanceof Error ? error.message : 'تعذر تنفيذ العملية');
      throw error;
    }
    finally { setBusy(false); }
  }
  async function enterAgentAccount(agent: AgentSummary) {
    setActingAsAgent(agent.id);
    setActingAs(agent.id);
    setData(emptyBootstrap({ role: 'agent', id: agent.id, name: agent.name, impersonatedByAdmin: true }));
    setLastSyncedAt(null);
    setPhoneEnabled(false);
    setView('overview');
    setSelected(null); setEditing(null); setNotificationsOpen(false); setMenuOpen(false);
    try {
      const next = await refresh();
      if (next.actor.id !== agent.id || !next.actor.impersonatedByAdmin) throw new Error('تعذر فتح حساب المندوبة.');
      setToast(`أنت الآن داخل حساب ${agent.name}.`);
    } catch (error) {
      setActingAsAgent(''); setActingAs('');
      await refresh().catch(() => {});
      setToast(error instanceof Error ? error.message : 'تعذر فتح حساب المندوبة.');
    }
  }
  async function returnToAdmin() {
    setActingAsAgent(''); setActingAs('');
    setData(emptyBootstrap()); setLastSyncedAt(null);
    setView('team'); setSelected(null); setEditing(null); setNotificationsOpen(false); setMenuOpen(false);
    try { await refresh(); setToast('رجعت إلى حساب المدير.'); }
    catch (error) { setToast(error instanceof Error ? error.message : 'تعذر تحديث حساب المدير.'); }
  }
  async function create(input: OrderInput) {
    try {
      if(input.reservedDate!==undefined || booking) {
        const send=booking?.send;
        const result=await action(()=>api<Order|true>(send?'releaseReservation':'saveReservation',{order:input,date:input.reservedDate,version:booking?.row.version}),send?'تم تحويل الحجز إلى طلب. راجع حالة الشحنة.':'تم حفظ الحجز في الطلبات دون إرسال.');
        if(!booking)saveDraft(data.actor);
        setFormOpen(false);setBooking(null);navigate('orders');
        if(result&&result!==true)setSelected(result);
        return;
      }
      const result = await action(() => api<Order>('createOrder', { order: input }), 'تم حفظ الطلب، افتح التفاصيل لمراجعة حالة الشحنة.');
      if(result && !replacementSource) saveDraft(data.actor);
      setFormOpen(false); setReplacementSource(null); setSelected(result || null);
    } catch { /* toast explains the error */ }
  }
  async function update(id: string, patch: Record<string, unknown>, success: string) {
    try { await action(() => api<Order>('updateOrder', { id, ...patch }), success); } catch { /* toast explains the error */ }
  }
  useEffect(()=>{document.querySelector('.app-shell .main')?.scrollTo(0,0);window.scrollTo(0,0)},[view]);
  const navigate = (next: View) => { setView(next); setMenuOpen(false); setFilter('all'); setQuery(''); setScope(blankScope); setVisibleLimit(30); setBatchMode(false); setSelectedOrderIds(new Set()); };
  const openOrders = (status: 'all' | OrderStatus, active=false) => {
    setView('orders'); setMenuOpen(false); setFilter(status); setQuery(''); setScope({...blankScope,active}); setVisibleLimit(30); setBatchMode(false); setSelectedOrderIds(new Set());
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  function downloadOrders(orders: Order[]) {
    if (!orders.length) return;
    let url: string | null = null;
    try {
      const csv = exportOrdersCsv(orders.map((order) => ({ ...order, exportNumber: orderNumber(order) })));
      url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `rukn-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setToast(`تم تجهيز ملف CSV لعدد ${orders.length} طلب.`);
    } catch {
      setToast('تعذر تجهيز ملف CSV على هذا الجهاز. حاول من متصفح آخر.');
    } finally {
      if (url) {
        const objectUrl = url;
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
    }
  }
  function toggleBatchOrder(id: string) {
    setSelectedOrderIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  function toggleAllBatchOrders(orders: Order[]) {
    setSelectedOrderIds((current) => {
      const next = new Set(current);
      if (orders.every((order) => next.has(order.id))) orders.forEach((order) => next.delete(order.id));
      else orders.forEach((order) => next.add(order.id));
      return next;
    });
  }
  async function copyBatchCodes(kind: 'rukn' | 'darb') {
    if (!batchOrders.length) return;
    const lines = batchOrders.map((order) => kind === 'rukn' ? orderNumber(order) : order.shipmentReference).filter(Boolean);
    if (!lines.length) return;
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setToast(`نُسخ ${lines.length} كود ${kind === 'rukn' ? 'من ركن' : 'من درب السبيل'}.`);
    } catch {
      setToast('تعذر النسخ من المتصفح. جرّب فتح ركن عبر HTTPS والسماح للحافظة.');
    }
  }

  const replacements = useMemo(() => buildReplacementSuggestions(data.orders), [data.orders]);
  const actionQueue = useMemo(() => buildActionQueue(data.orders, lastSyncedAt?.getTime(), replacements), [data.orders, lastSyncedAt, replacements]);

  if (authenticated === null) return <div className="loading-screen"><span className="brand-mark"><img src="/rukn-logo.png" alt="ركن" /></span>{authError ? <><CircleAlert size={24} /><p role="alert">{authError}</p><button className="btn primary" onClick={() => void checkSession()}>إعادة المحاولة</button></> : <><div className="spinner" /><p>جاري تجهيز مساحة عملك…</p></>}</div>;
  if (!authenticated) return <Login onLogin={async (mode, token, username) => { if (mode === 'admin') await login(token); else await loginAgent(username, token); const actor = await session(); if (!actor) throw new Error('تعذر التحقق من الجلسة.'); refreshRequest.current += 1; setData(emptyBootstrap(actor)); setLastSyncedAt(null); setSyncError(''); setAuthenticated(true); void refresh().catch(() => {}); }} />;

  const sidebarGroups: { title: string; keys: View[] }[] = [
    { title: 'العمليات اليومية', keys: ['overview', 'orders', 'attention', 'shipping', 'inventory'] },
    { title: 'الحساب', keys: [data.actor.role === 'admin' ? 'team' : 'wallet', 'settings'] },
  ];
  const mobileDestinations: (View | 'create')[] = [
    'overview', 'orders', 'create', data.actor.role === 'admin' ? 'attention' : 'wallet', 'inventory',
  ];
  const CurrentIcon = navigation[view].icon;

  return <BankContext.Provider value={data.settings.transfer}><div className="app-shell" data-density={dense?"dense":"regular"}>
    <a className="skip-link" href="#rukn-main">تخطّي القائمة إلى المحتوى</a>
    {menuOpen && <button className="mobile-scrim" aria-label="إغلاق القائمة" onClick={closeMenu} />}
    <aside id="workspace-menu" ref={mobileMenuRef} className={`sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="sidebar-brand"><div className="brand-mark"><img src="/rukn-logo.png" alt="" /></div><div><strong>ركن</strong><small>إدارة الطلبات</small></div></div>
      <div className="workspace-label">مساحة العمل <span>{data.actor.role === 'admin' ? 'الإدارة' : 'المندوبات'}</span></div>
      <nav className="side-nav" aria-label="التنقل الرئيسي">
        {sidebarGroups.map(({ title, keys }) => <div className="nav-group" key={title} role="group" aria-label={title}>
          <p>{title}</p>
          {keys.map((key) => {
            const { icon: Icon, label } = navigation[key];
            const badge = key === 'orders' ? metrics.total : key === 'attention' && lastSyncedAt && actionQueue.length > 0 ? actionQueue.length : null;
            return <button type="button" key={key} className={view === key ? 'active' : ''} aria-current={view === key ? 'page' : undefined} onClick={() => { if (menuOpen) closeMenu(); navigate(key); }}>
              <span className="nav-glyph" aria-hidden="true"><Icon size={18} strokeWidth={1.9} /></span>
              <span className="nav-label">{label}</span>{badge !== null && <b>{badge}</b>}
            </button>;
          })}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-tip"><RefreshCw size={18} /><strong>مزامنة تلقائية</strong><span>تُراجع حالات الشحن كل خمس دقائق.</span></div>
        <div className="sidebar-user"><span className="avatar">{data.actor.name.slice(0, 1)}</span><div><strong>{data.actor.name}</strong><small>{actingAs ? 'دخول المدير كالمندوبة' : data.actor.manager?'مسؤول العمليات':data.actor.role === 'admin' ? 'مدير المتجر' : 'مندوبة'}</small></div><button aria-label={actingAs ? 'العودة إلى حساب المدير' : 'تسجيل الخروج'} title={actingAs ? 'العودة إلى حساب المدير' : 'تسجيل الخروج'} onClick={async () => { if (actingAs) { await returnToAdmin(); return; } try { if (phoneEnabled) await disablePhoneNotifications(); await logout(); clearSessionData(); } catch (error) { setToast(error instanceof Error ? error.message : 'تعذر تسجيل الخروج'); } }}><LogOut size={18} /></button></div>
      </div>
    </aside>

    <main className="main" id="rukn-main">
      <header className="topbar"><div className="topbar-right"><button ref={menuTriggerRef} className="icon-button menu-button" type="button" aria-label="القائمة" aria-controls="workspace-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={21} aria-hidden="true" /></button><img className="top-wordmark" src="/rukn-logo.png" alt="ركن"/><div className="breadcrumb"><span className="nav-glyph" aria-hidden="true"><CurrentIcon size={17} strokeWidth={1.9} /></span><span className="breadcrumb-parent">مساحة العمل</span><ChevronLeft className="breadcrumb-divider" size={14} aria-hidden="true" /><b>{navigation[view].label}</b></div></div><div className="topbar-left"><button type="button" className="notification-trigger" aria-label={`الإشعارات، ${unreadNotifications} غير مقروء`} title="الإشعارات" onClick={() => setNotificationsOpen(true)}><Bell size={20} />{unreadNotifications > 0 && <span className="notification-badge">{unreadNotifications>99?'99+':unreadNotifications}</span>}</button><span className={`sync-time ${syncError ? 'has-error' : ''}`} role="status">{syncError ? 'تعذر التحديث' : lastSyncedAt ? `آخر تحديث ${lastSyncedAt.toLocaleTimeString('ar-LY', { hour: 'numeric', minute: '2-digit' })}` : 'جاري تحميل البيانات'}</span><button type="button" className="sync-button" aria-label="تحديث الطلبات" title="تحديث الطلبات" disabled={refreshing} onClick={() => void refresh().catch(() => {})}><RefreshCw size={16} className={refreshing ? 'spin' : ''} /><span>تحديث</span></button><span className="date-pill"><Clock3 size={15} />{today}</span><span className="top-avatar">{data.actor.name.slice(0, 1)}</span></div></header>
      <div className="content" data-rukn-view={view}>
        {actingAs && <div className="acting-as-banner" role="status"><span>أنت داخل حساب {data.actor.name} بصلاحيات المندوبة.</span><button type="button" onClick={() => void returnToAdmin()}>العودة إلى الإدارة</button></div>}
        {syncError && <div className="sync-warning" role="alert"><CircleAlert size={19} /><span>تعذر تحديث البيانات: {syncError}. {lastSyncedAt ? 'قد تكون الأرقام قديمة.' : 'لم يتم تحميل الطلبات بعد.'}</span><button type="button" disabled={refreshing} onClick={() => void refresh().catch(() => {})}>إعادة المحاولة</button></div>}
        {!lastSyncedAt && <div className="initial-data-loading" role="status">{refreshing ? <div className="spinner" /> : <CircleAlert size={20} />}<span>{refreshing ? 'جاري جلب الطلبات والبيانات من الخادم…' : 'لا يمكن عرض أرقام الطلبات حتى ينجح التحديث. اضغط إعادة المحاولة أعلاه.'}</span></div>}
        {lastSyncedAt && view === 'overview' && <>
          <div className="daily-overview"><section className="hero" aria-label="ملخص مساحة العمل">
            <StudioMark/><div className="hero-copy"><div className="work-date"><Clock3 size={14}/>{today}</div>
              <div className="eyebrow"><span className="pulse-dot" /> مساحة عمل ركن <span className="hero-date">{today}</span></div>
              <h1>أهلًا، {data.actor.name}</h1>
              <p>{statusCounts.postponed ? 'طلبات مؤجلة للمراجعة · '+statusCounts.postponed : 'تابع الطلبات والتوصيل من مكان واحد.'}</p>
              <button className="btn light" onClick={() => setFormOpen(true)}><Plus size={19} /> تسجيل طلب جديد <ArrowLeft size={18} /></button>
            </div>
            <div className="hero-summary" aria-label="حالة الطلبات الآن">
              <button type="button" onClick={() => openOrders('all',true)}><span>طلبات جارية</span><strong>{metrics.active}</strong><ArrowLeft size={18} /></button>
              <button type="button" onClick={() => openOrders('on_way')}><span>في الطريق</span><strong>{metrics.onWay}</strong><ArrowLeft size={18} /></button>

            </div>
          </section>
          <div className="status-shortcuts" role="group" aria-label="الانتقال السريع حسب حالة الطلب">
            {([['confirmed', 'قيد التجهيز'], ['processing', 'قيد المعالجة'], ['postponed', 'مؤجل'], ['delivered', 'تم التسليم']] as const).map(([status, label]) =>
              <button type="button" key={status} className={`status-shortcut status-shortcut-${status}`} onClick={() => openOrders(status)} aria-label={`عرض ${statusCounts[status] || 0} طلب بحالة ${label}`}>
                <span>{status==='confirmed'?<Box size={17}/>:status==='processing'?<RefreshCw size={17}/>:status==='postponed'?<Clock3 size={17}/>:<PackageCheck size={17}/>}{label}</span><strong>{statusCounts[status] || 0}</strong><ArrowLeft size={15} aria-hidden="true" />
              </button>)}
          </div>
          <button type="button" className="desk-link" onClick={()=>navigate('attention')}><ListTodo size={19}/> <span>تحتاج متابعة</span><b>{actionQueue.length}</b><ArrowLeft size={17}/></button>
          <ActivityChart days={weeklyActivity} onInspect={date=>{openOrders('all');setScope({...blankScope,from:date,to:date})}}/></div>
          {data.reservations?.some(r=>r.date<=todayLY())&&<button className="desk-link" onClick={()=>openOrders('all')}><Clock3 size={18}/> حجوزات حان موعدها <b>{data.reservations.filter(r=>r.date<=todayLY()).length}</b><ArrowLeft size={18}/></button>}
          {data.actor.role === 'admin' && <ReviewDesk data={data} open={setSelected} team={()=>navigate('team')} />}

          {!data.shippingReport && smsCreditFailures > 0 && <div className="notice sms-credit-warning" role="alert"><CircleAlert size={20} /><span><strong>تعذّر إرسال رسائل {smsCreditFailures} طلب.</strong> رِسالة أبلغت أن الرصيد لم يكفِ وقت الإرسال. {data.actor.role === 'admin' ? 'اشحن الرصيد ثم افتح الطلبات لإعادة إرسال الرسائل الفاشلة.' : 'أبلغ المدير بشحن الرصيد، وبعدها افتح طلبك لإعادة الإرسال.'}</span>{data.actor.role === 'admin' && <a href="https://dashboard.resala.ly/" target="_blank" rel="noopener noreferrer">فتح رِسالة <ArrowUpLeft size={16} /></a>}</div>}
          {!data.shippingReport && uncertainSmsCount > 0 && <div className="notice attention" role="alert"><CircleAlert size={20} /><span><strong>حالة رسائل {uncertainSmsCount} طلب غير مؤكدة.</strong> {data.actor.role === 'admin' ? 'راجع سجل رِسالة قبل أي إعادة؛ قد تكون الرسائل وصلت.' : 'أبلغ المدير ليتحقق من سجل رِسالة قبل أي إعادة.'}</span><button onClick={() => navigate('orders')}>عرض الطلبات <ArrowLeft size={16} /></button></div>}
          {phoneSupported && !phoneEnabled && <div className="notice notification-invite"><Bell size={20} /><span><strong>تحديثات ركن توصلك على الهاتف.</strong> فعّل الإشعارات لتصلك الرسائل وتحديثات الطلبات حتى لو ركن مقفول.</span><button onClick={() => void enablePhoneNotifications()}>تفعيل الإشعارات <ArrowLeft size={16} /></button></div>}
          {data.actor.role === 'admin' && !data.resalaConfigured && <div className="notice"><MessageCircle size={20} /><span><strong>رسائل الزبائن تنتظر قوالب رسالة.</strong> أضف معرّفَي القالبين المعتمدين على الخادم لتبدأ الرسائل التلقائية.</span><button onClick={() => navigate('settings')}>التفاصيل <ArrowLeft size={16} /></button></div>}
          <details className="overview-more"><summary>تفاصيل الأداء والمراجعة اليومية</summary>
          <button type="button" className="btn ghost rhythm-inventory-quick" onClick={() => navigate('inventory')}><Box size={17} /> عرض المخزون والتصنيع</button>
          <div className="section-heading"><div><span className="overline">ملخص الطلبات</span><h2>أرقامك بنظرة واحدة</h2></div><span className="muted">تتحدث تلقائيًا مع كل طلب</span></div>
          <div className="metric-grid">
            <Metric icon={ClipboardList} label="إجمالي الطلبات" value={String(metrics.total)} note="اضغط لعرض كل الطلبات" tone="teal" onClick={() => openOrders('all')} />
            <Metric icon={Truck} label="طلبات في الطريق" value={String(metrics.onWay)} note="اضغط لعرض الطلبات" tone="blue" onClick={() => openOrders('on_way')} />
            {data.actor.role === 'admin' ? <><Metric icon={CreditCard} label="قيمة الطلبات" value={money(metrics.revenue)} note="الطلبات الجارية والمسلّمة فقط" tone="amber" /><Metric icon={ArrowDownLeft} label="رصيد للمطابقة" value={money(metrics.due)} note={`${money(metrics.paid)} تم تحصيلها`} tone="rose" /></> : <><Metric icon={Wallet} label="عمولتي المستحقة" value={money(data.commission.earned)} note="15 د.ل بعد التسليم لكل طلب" tone="amber" /><Metric icon={ArrowDownLeft} label="المتبقي لي" value={money(data.commission.due)} note={`${money(data.commission.paid)} تم صرفها`} tone="rose" /></>}
          </div>
        {data.actor.role === 'admin' && <DailyReviewPanel orders={data.orders} reviewedIds={data.dailyReviewedIds} date={data.dailyReviewDate} busy={busy} onOpen={setSelected} onReview={async (id) => { try { const result = await action(() => api<{ order: Order & { deletedAt?: string } }>('reviewShipment', { id })); setToast(result.order.deletedAt ? 'نُقل الطلب إلى المحذوفات' : 'تم فحص الشحنة في درب السبيل وتسجيل مراجعتها اليوم'); } catch { /* action displays the error */ } }} />}

          </details>
          <section className="live-desk">
            <div className="panel">
              <header><h2>أحدث الطلبات</h2><button type="button" onClick={()=>navigate('orders')}>عرض الكل <ArrowLeft size={16}/></button></header>
              {recentOrders.map(order=><button className="recent-order" key={order.id} onClick={()=>setSelected(order)}>
                <bdi dir="ltr">{orderNumber(order)}</bdi>
                <span><strong>{order.customer}</strong><small>{order.city} · {shortDate(order.createdAt)}</small></span>
                <Status value={order.status} carrier={order.darbStatus}/><ChevronLeft size={15}/>
              </button>)}
              {!recentOrders.length&&<Empty title="لا توجد طلبات بعد" description="سجّل بيانات الزبون والمنتجات لبدء التجهيز." onClick={()=>setFormOpen(true)}/>}
            </div>
            <div className="panel">
              <header><h2>طلبات جارية حسب المدينة</h2><MapPin size={18}/></header>
              {cityTotals.map(([city,count])=><button type="button" key={city} className="city-orders" onClick={()=>{openOrders('all',true);setScope({...blankScope,city,active:true})}}>
                <span>{city}</span><b>{count}</b><progress value={count} max={metrics.active} aria-label={city}/></button>)}
              {!cityTotals.length&&<p>لا توجد طلبات جارية لعرضها.</p>}
              {data.actor.role==='admin'&&<button className="desk-settings" onClick={()=>navigate('settings')}><Settings2 size={16}/> إعدادات الربط <ArrowLeft size={15}/></button>}
            </div>
          </section>
        </>}

        {lastSyncedAt && view === 'attention' && <>
          <ActionQueuePage entries={actionQueue} onOpen={setSelected} />
        </>}

        {lastSyncedAt && view === 'orders' && <>
          <div className="orders-head"><h1>الطلبات <small aria-live="polite">{visible.length}</small></h1>
           <button type="button" className="density-switch" aria-label="عرض مكثّف" aria-pressed={dense} title="تغيير كثافة القائمة" onClick={()=>{setDense(!dense);try{localStorage.setItem('rukn:compact-rows',dense?'0':'1')}catch{/* Device storage is optional. */}}}>{dense?<Rows3 size={18}/>:<Rows4 size={18}/>}<span>{dense?'عرض مريح':'عرض مكثّف'}</span></button><button type="button" className="btn primary" onClick={()=>setFormOpen(true)}><Plus size={18}/>طلب جديد</button></div>
          <Reservations rows={data.reservations||[]} busy={busy} edit={(row,send)=>{setBooking({row,send});setFormOpen(true)}} cancel={row=>{void action(()=>api('cancelReservation',{id:row.order.id,version:row.version}),'تم إلغاء الحجز').catch(()=>{})}}/>
          <div className="panel list-panel order-hub">
            <div className="search"><Search size={18} /><input ref={searchInputRef} type="search" aria-label="بحث في الطلبات" placeholder="بحث بالاسم، الهاتف، المدينة أو الكود…" onPaste={e=>{const text=e.clipboardData.getData("text");if(codeList(text).length){e.preventDefault();setQuery(text.replace(/\s+/g," ").trim())}}} value={query} onChange={(e) => setQuery(e.target.value)} />{query?<button type="button" aria-label="مسح البحث" onClick={()=>{setQuery('');searchInputRef.current?.focus()}}><X size={18}/></button>:<kbd dir="ltr">Ctrl K</kbd>}</div>
            <CodeResults query={query} rows={visible} clear={()=>setQuery('')}/>
            <details className="advanced"><summary><SlidersHorizontal size={17}/> أدوات وفرز {Object.values(scope).some(Boolean)&&<b>تصفية نشطة</b>}</summary><div className="list-toolbar">
              {data.actor.role === 'admin' && <button className="btn ghost" onClick={async () => { try { setTrash(await api<Order[]>('trash')); } catch { setToast('تعذر فتح المحذوفات'); } }}>المحذوفات</button>}
              {data.actor.role === 'admin' && <button className="btn ghost" onClick={() => setCustomerHistoryOpen(true)}>سجل الزبائن</button>}

              <div className="list-tools">
                <label className="sort-control">ترتيب
                  <select aria-label="ترتيب الطلبات" value={sort} onChange={(e) => setSort(e.target.value as OrderSort)}>
                    <option value="newest">الأحدث</option><option value="oldest">الأقدم</option><option value="city">المدينة والمنطقة</option><option value="highest_total">الأعلى قيمة</option><option value="lowest_total">الأقل قيمة</option>
                  </select>
                </label>
                <button className="btn ghost" type="button" aria-pressed={batchMode} onClick={() => { setBatchMode(!batchMode); setSelectedOrderIds(new Set()); }}>{batchMode ? 'إنهاء التحديد' : 'طباعة وتحديد'}</button>
                <button className="btn ghost export-button" disabled={!visible.length} onClick={() => downloadOrders(visible)} title="تصدير النتائج الظاهرة فقط"><Download size={16} /> CSV</button>
              </div>
            </div>
            <section className="order-scope" aria-label="تصفية الطلبات">
              <button type="button" aria-pressed={scope.active} onClick={()=>{setScope({...scope,active:!scope.active});setFilter('all')}}>قيد المتابعة</button>
              <select aria-label="تاريخ تسجيل الطلب" value={scope.days} onChange={e=>setScope({...scope,from:"",to:"",days:Number(e.target.value)})}><option value={0}>كل الفترات</option><option value={1}>اليوم</option><option value={7}>آخر 7 أيام</option><option value={30}>آخر 30 يومًا</option></select>
              <select aria-label="حالة درب السبيل" value={scope.carrier} onChange={e=>{setScope({...scope,active:false,carrier:e.target.value});setFilter('all')}}><option value="">حالات درب السبيل</option>{Array.from(new Set(data.orders.map(o=>o.darbStatus).filter(Boolean))).sort().map(k=><option key={k} value={k}>{carrierLabel(k)==='حالة أخرى'?k:carrierLabel(k)} ({data.orders.filter(o=>o.darbStatus===k).length})</option>)}</select>
              <select aria-label="مدينة الطلب" value={scope.city} onChange={e=>setScope({...scope,city:e.target.value})}><option value="">كل المدن</option>{cities.map(city=><option key={city}>{city}</option>)}</select>
              {data.actor.role==='admin' && <select aria-label="المندوبة المسؤولة" value={scope.agent} onChange={e=>setScope({...scope,agent:e.target.value})}><option value="">كل المندوبات</option><option value="none">بدون مندوبة</option>{data.agents.map(a=><option key={a.id} value={a.id}>{a.name}{a.enabled?'':' · مؤرشف'}</option>)}</select>}

              <DeskFilters scope={scope} orders={data.orders} change={setScope}/>
              <button type="button" disabled={!hasFilters} onClick={()=>{setScope(blankScope);setQuery('');setFilter('all');setSelectedOrderIds(new Set())}}>مسح الفلاتر</button>
            </section></details>
            <div className="filters stage-picker" aria-label="حالات الطلبات">
              <button type="button" className={filter==='all'?'selected':''} aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>الكل <small>{scoped.length}</small></button>
              {stageOptions.filter(({key})=>key==='postponed').map(({key,label,count})=><button key={key} type="button" className={filter===key?'selected':''} aria-pressed={filter === key} onClick={()=>setFilter(key)}>{label} <small>{count}</small></button>)}
              {!scope.carrier&&stageOptions.filter(({key})=>['confirmed','processing','on_way','delivery_failed','cancelled','delivered'].includes(key)).map(({key,label,count})=><button type="button" key={key} className={'pc-stage '+(filter===key?'selected':'')} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label} <small>{count}</small></button>)}
              {!scope.carrier&&<select aria-label="تصفية حسب حالة الطلب" value={filter} onChange={e=>setFilter(e.target.value as DisplayStage|'all')}>
                <option value="all">كل الحالات</option>
                {stageGroups.map(([label,keys])=>{
                  const rows=stageOptions.filter(item=>keys.some(k=>k===item.key));
                  return rows.length?<optgroup key={label} label={label}>{rows.map(item=><option key={item.key} value={item.key}>{item.label} ({item.count})</option>)}</optgroup>:null;
                })}
              </select>}
            </div>
            <OrderDesk key={data.actor.id} orders={data.orders} rows={batchMode?batchOrders:visible} batch={batchMode} filtered={hasFilters} view={{scope,sort,filter}} open={setSelected}
              apply={v=>{setScope(v.scope);setSort(v.sort);setFilter(v.filter);setQuery('');setSelectedOrderIds(new Set());setBatchMode(false)}}/>
            {batchMode && <div className="batch-code-bar"><div><strong>{batchOrders.length} طلبية محددة</strong><small>حدّد من القائمة، أو اختر كل نتائج البحث والتصفية. النسخ والطباعة للنتائج المحددة ضمن الفلاتر الحالية فقط.</small></div><div className="batch-code-actions"><button type="button" className="btn ghost" disabled={!visible.length} onClick={() => toggleAllBatchOrders(visible)}>{visible.length && visible.every((order) => selectedOrderIds.has(order.id)) ? 'إلغاء تحديد النتائج' : `تحديد النتائج (${visible.length})`}</button><button type="button" className="btn ghost" disabled={!batchOrders.length} onClick={() => void copyBatchCodes('rukn')}>نسخ أكواد ركن</button><button type="button" className="btn ghost" disabled={!batchOrders.some((order) => order.shipmentReference)} onClick={() => void copyBatchCodes('darb')}>نسخ أكواد درب السبيل</button></div><PrintOptions orders={batchOrders} size={labelSize} change={setLabelSize}/></div>}
            {visible.length ? <><OrderList sort={sort} setSort={setSort} orders={visible.slice(0, visibleLimit)} onSelect={setSelected} batchMode={batchMode} selectedIds={selectedOrderIds} onToggle={toggleBatchOrder} />{visible.length > visibleLimit && <div className="load-more"><span>عرض {visibleLimit} من {visible.length} طلب</span><button type="button" className="btn ghost" onClick={() => setVisibleLimit((value) => value + 30)}>عرض المزيد</button></div>}</> : <Empty title={hasFilters ? 'لا توجد طلبات مطابقة' : 'ما فيش طلبات هنا بعد'} description={hasFilters ? 'جرّب تغيير البحث أو حالة الطلب.' : 'أضف أول طلب جديد.'} onClick={hasFilters ? undefined : () => setFormOpen(true)} />}
          </div>
        </>}

        {lastSyncedAt && view === 'shipping' && <>
          {data.actor.role === 'admin' && <CarrierDesk report={data.shippingReport} />}
          <PageTitle overline="درب السبيل" title="كل شحنة تحت عينك." description="ابحث في شحناتك، انسخ أرقام التتبع وتابع تحديثاتها." />
          <div className="shipping-banner"><div className="shipping-logo"><Truck size={28} /></div><div><strong>الربط مع درب السبيل</strong><p>عند إضافة طلب جديد، تُنشأ شحنته مباشرة بعد التأكيد.</p></div><span className="connection-dot">تكامل الشحن</span></div>
          <div className="panel list-panel">
            <div className="panel-head"><div><span className="overline">شحناتك</span><h2>سجل التوصيل</h2></div></div>
            <div className="list-toolbar">
              <div className="search"><Search size={18} /><input type="search" aria-label="بحث في الشحنات" placeholder="ابحث باسم الزبون أو رقم التتبع…" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
              <div className="list-tools">
                <label className="sort-control">ترتيب
                  <select aria-label="ترتيب الشحنات" value={sort} onChange={(e) => setSort(e.target.value as OrderSort)}>
                    <option value="newest">الأحدث</option><option value="oldest">الأقدم</option><option value="city">المدينة والمنطقة</option><option value="highest_total">الأعلى قيمة</option><option value="lowest_total">الأقل قيمة</option>
                  </select>
                </label>
                <button className="btn ghost export-button" disabled={!shippingOrders.length} onClick={() => downloadOrders(shippingOrders)}><Download size={16} /> CSV</button>
              </div>
              <span className="count-pill">{shippingOrders.length} شحنة</span>
            </div>
            {shippingOrders.length ? <><OrderList orders={shippingOrders.slice(0, visibleLimit)} onSelect={setSelected} showTracking sort={sort} setSort={setSort} />{shippingOrders.length > visibleLimit && <div className="load-more"><span>عرض {visibleLimit} من {shippingOrders.length} شحنة</span><button type="button" className="btn ghost" onClick={() => setVisibleLimit((value) => value + 30)}>عرض المزيد</button></div>}</> : <Empty title={query.trim() ? 'لم نجد شحنات مطابقة' : 'لا توجد شحنات بعد'} description={query.trim() ? 'جرّب رقم تتبع أو اسمًا آخر.' : 'أضف أول طلب ليظهر رقم التتبع وتحديثاته هنا.'} onClick={query.trim() ? undefined : () => setFormOpen(true)} />}
          </div>
        </>}

        {lastSyncedAt && view === 'inventory' && <InventoryPage orders={data.orders} open={setSelected} editable={data.actor.role === 'admin'} />}
        {lastSyncedAt && view === 'team' && data.actor.role === 'admin' && <><ManagerPanel data={data} run={action} busy={busy}/><Collections orders={data.orders} open={setSelected}/><TeamPage agents={data.agents} finance={data.finance} requests={data.payoutRequests} busy={busy} run={action} onEnterAgent={enterAgentAccount} /></>}
        {lastSyncedAt && view === 'wallet' && data.actor.role === 'agent' && <WalletPage entries={data.walletEntries} summary={data.commission} orders={data.orders} profile={data.payoutProfile} requests={data.payoutRequests} busy={busy} onSaveProfile={async (profile) => { await action(() => api('savePayoutProfile', { profile }), 'تم حفظ بيانات الاستلام'); }} onRequestPayout={async () => { await action(() => api('requestPayout'), 'وصل طلب السحب للمدير'); }} onCancelPayout={async (id) => { await action(() => api('cancelPayout', { id }), 'أُلغي طلب السحب'); }} refreshing={refreshing} onRefresh={() => void refresh().catch(() => {})} onOpenOrder={setSelected} />}
        {lastSyncedAt && view === 'settings' && data.actor.role === 'admin' && <SettingsPage settings={data.settings} resalaConfigured={data.resalaConfigured} smsCreditFailures={smsCreditFailures} busy={busy} onSave={async (next) => { try { await action(() => api<Settings>('saveSettings', { settings: next }), 'تم حفظ الإعدادات'); } catch { /* toast */ } }} />}
        {lastSyncedAt && view === 'settings' && data.actor.role === 'agent' && <AgentSettingsPage busy={busy} run={action} />}
      </div>
    </main>
    <nav className="bottom-tabs" aria-label="التنقل السريع">
      {mobileDestinations.map((key) => {
        if (key === 'create') return <button type="button" key={key} className="tab-create" onClick={() => setFormOpen(true)}>
          <span className="nav-glyph" aria-hidden="true"><Plus size={22} strokeWidth={2.3} /></span><span>طلب جديد</span>
        </button>;
        const { icon: Icon, short } = navigation[key];
        const hasAttention = key === 'attention' && lastSyncedAt && actionQueue.length > 0;
        return <button type="button" key={key} className={!notificationsOpen && view === key ? 'active' : ''} aria-current={!notificationsOpen && view === key ? 'page' : undefined}
          aria-label={hasAttention ? `المتابعة: ${actionQueue.length} طلب يحتاج إجراء` : undefined} onClick={() => navigate(key)}>
          <span className="nav-glyph" aria-hidden="true"><Icon size={20} strokeWidth={1.9} />{hasAttention && <span className="tab-attention-dot" />}</span><span>{short}</span>
        </button>;
      })}
    </nav>
    {trash && data.actor.role === 'admin' && <TrashDialog orders={trash} busy={busy} onClose={() => setTrash(null)}
      renderStatus={order => <Status value={order.status} carrier={order.darbStatus} />}
      onDeleteShipment={async order => {
        if (!window.confirm('حذف الشحنة نهائيًا من درب السبيل؟')) return;
        try { await action(() => api('deleteOrder', { id: order.id }), 'حُذفت الشحنة'); setTrash(await api<Order[]>('trash')); } catch { /* toast */ }
      }}
      onRestore={async order => {
        try { await action(() => api('restoreOrder', { id: order.id }), 'تمت استعادة الطلب'); setTrash(old => old?.filter(row => row.id !== order.id) ?? null); } catch { /* toast */ }
      }} />}
    {customerHistoryOpen && <CustomerHistoryPanel onClose={() => setCustomerHistoryOpen(false)} />}
    {editing && <EditOrder order={editing} actor={data.actor} agents={data.agents} busy={busy} close={() => setEditing(null)} save={async form => { try { const result = await action(() => api<Order>('editOrder', { id:editing.id, version:editing.updatedAt, order:form }), 'حُفظت التعديلات'); setEditing(null); setSelected(result); } catch { /* toast */ } }} />}
    {formOpen && <OrderForm booking={booking?{...booking.row.order,reservedDate:booking.send?undefined:booking.row.date}:undefined} release={booking?.send} history={data.orders} replacement={replacementSource ? replacementDraft(replacementSource, data.settings.serviceId) : undefined} replacementOfNumber={replacementSource ? orderNumber(replacementSource) : undefined} onClose={() => { setBooking(null); setFormOpen(false); if (replacementSource) setSelected(replacementSource); setReplacementSource(null); }} onCreate={create} busy={busy} defaultServiceId={data.settings.serviceId} agents={data.agents} actor={data.actor} />}
    {selected && !editing && <OrderDetails key={selected.id} linkedReplacement={data.orders.find((order) => order.replacementOfId === selected.id)} onPrepareReplacement={() => { setReplacementSource(selected); setSelected(null); setFormOpen(true); }} suggestions={replacements.get(selected.id)} onOpenReplacement={next=>{setSelected(next);if(next.readyToRetry&&canCorrectShipment(next))requestAnimationFrame(()=>document.getElementById('retry-shipment')?.scrollIntoView({block:'center'}))}} onEdit={() => setEditing(selected)} order={selected} onClose={() => setSelected(null)} onAction={async (name, params, success) => {
      try {
        const result = await action(() => api<Order>(name, { id: selected.id, ...params }), ['retryMessage', 'syncOrder'].includes(name) ? undefined : success);
        if (name === 'syncOrder') setToast(result.carrierDeletedAt ? 'نُقل الطلب إلى المحذوفات' : success);
        if (name === 'deleteOrder' || result.carrierDeletedAt) setSelected(null);
        else setSelected(result);
        if (name === 'retryMessage') {
          const field = params.stage === 'onWay' ? 'onWaySms' : params.stage === 'postponed' ? 'postponementSms' : 'confirmationSms';
          setToast(result[field] === 'failed' ? smsFailureText(result[`${field}Error`]) : result[field] === 'sent' ? 'قبلت رِسالة طلب الإرسال. سنحدّث حالة التسليم عند وصولها.' : result[field] === 'needs_key' ? 'قالب رِسالة غير جاهز؛ راجع إعدادات الربط.' : 'حالة الرسالة تحتاج مراجعة في رِسالة.');
        }
      } catch { /* toast explains the error */ }
    }} busy={busy} actor={data.actor} agents={data.agents} resalaConfigured={data.resalaConfigured} />}
    {notificationsOpen && <NotificationsPanel items={data.notifications} actor={data.actor} agents={[...data.agents,...(data.managers||[])]} phoneSupported={phoneSupported} phoneEnabled={phoneEnabled} busy={busy} onClose={() => setNotificationsOpen(false)} onEnablePhone={() => void enablePhoneNotifications()} onDisablePhone={() => void disablePhoneNotifications()} onRepairPhone={() => void repairPhoneNotifications()} onTestPhone={() => testPhoneNotifications()} onRead={(item) => void markRead(item)} onMarkAll={async () => { const items = await action(() => api<NotificationRecord[]>('markAllNotificationsRead')); const changed = new Map(items.map((item) => [item.id, item])); setData((current) => ({ ...current, notifications: current.notifications.map((item) => changed.get(item.id) || item) })); }} onSend={async (recipient, title, body) => { const result = await action(() => api<{ count: number }>('sendNotification', { recipient, title, body })); setToast(`تم إرسال الإشعار إلى ${result.count} حساب.`); }} onOpen={(item) => { void markRead(item); setNotificationsOpen(false); if(item.kind==='stock_alert'){navigate('inventory');return;} if (item.kind === 'daily_digest') { navigate('overview'); return; } if (item.kind.startsWith('payout_')) { navigate(data.actor.role === 'admin' ? 'team' : 'wallet'); return; } void refresh().then((latest) => { if (latest.actor.id !== data.actor.id) return; const order = latest.orders.find((row) => row.id === item.orderId); if (order) setSelected(order); else setToast('هذه الطلبية لم تعد ضمن طلباتك الحالية.'); }).catch(() => setToast('تعذر فتح الطلب. حدّث القائمة وحاول مجددًا.')); }} />}
    {toast && <div className="toast" role="status" aria-live="polite"><Bell size={18} /><span>{toast}</span><button onClick={() => setToast('')} aria-label="إغلاق"><X size={15} /></button></div>}
    {batchMode&&<section className="batch-print-sheet" data-paper={labelSize} aria-hidden="true"><div className="batch-print-grid">{batchOrders.map(order=><article className="batch-print-label" key={order.id}><Label order={order}/></article>)}</div></section>}
  </div></BankContext.Provider>;
}

function Login({ onLogin }: { onLogin: (mode: 'admin' | 'agent', token: string, username: string) => Promise<void> }) {
  const [mode, setMode] = useState<'admin' | 'agent'>('admin');
  const [username, setUsername] = useState('');
  const [token, setToken] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  return <div className="login-screen"><div className="login-art"><div className="login-brand"><span className="brand-mark"><img src="/rukn-logo.png" alt="" /></span><strong>ركن</strong></div><div className="login-art-copy"><span className="overline">مساحة عملك الخاصة</span><h1>رتّب طلباتك.<br /><em>وخلّي الباقي علينا.</em></h1><p>من طلبات السوشيال ميديا إلى الشحن ورسائل الزبائن، كل خطوة واضحة وفي مكانها.</p><div className="login-features"><span><Check size={16} /> إدارة الطلبات</span><span><Check size={16} /> درب السبيل</span><span><Check size={16} /> رسالة SMS</span></div></div><div className="login-art-footer">صُمّم لعملك، على طريقتك.</div></div><div className="login-form-side"><div className="login-card"><span className="login-lock"><LockKeyhole size={24} /></span><span className="overline">أهلًا بعودتك</span><h2>ادخل لمساحة عملك</h2><div className="login-tabs"><button type="button" aria-pressed={mode === 'admin'} className={mode === 'admin' ? 'selected' : ''} onClick={() => { setMode('admin'); setError(''); }}>الإدارة</button><button type="button" aria-pressed={mode === 'agent'} className={mode === 'agent' ? 'selected' : ''} onClick={() => { setMode('agent'); setError(''); }}>الفريق</button></div><p>{mode === 'admin' ? 'استخدم كلمة مرور المدير.' : 'للمسؤول والمندوبات · أدخل اسم الدخول وكلمة المرور.'}</p><form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(''); try { await onLogin(mode, token.trim(), username.trim()); } catch (err) { setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول'); } finally { setBusy(false); } }}>{mode === 'agent' && <><label htmlFor="username">اسم الدخول</label><input id="username" dir="ltr" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required /></>}<label htmlFor="token">كلمة المرور</label><input id="token" type="password" autoComplete="current-password" placeholder={mode === 'admin' ? 'أدخل كلمة مرور المدير' : 'أدخل كلمة المرور'} value={token} onChange={(e) => setToken(e.target.value)} required /><button className="btn primary full" disabled={busy}>{busy ? 'جاري الدخول…' : 'دخول إلى اللوحة'} <ArrowLeft size={17} /></button></form>{error && <div className="form-error"><CircleAlert size={17} />{error}</div>}<div className="login-secure"><ShieldCheck size={17} /> بيانات الدخول محفوظة على الخادم.</div></div></div></div>;
}

function Metric({ icon, label, value, note, tone, onClick }: { icon: typeof Box; label: string; value: string; note: string; tone: string; onClick?: () => void }) {
  const content = <><div className="metric-top"><IconBox icon={icon} tone={tone} />{onClick && <ArrowUpLeft className="metric-go" size={19} aria-hidden="true" />}</div><span>{label}</span><strong>{value}</strong><small>{note}</small></>;
  return onClick ? <button type="button" className="metric metric-link" onClick={onClick} aria-label={`${label}: ${value}، عرض الطلبات`}>{content}</button> : <div className="metric">{content}</div>;
}

function PageTitle({ overline, title, description, action }: { overline: string; title: string; description: string; action?: () => void }) { return <div className="page-title"><div><span className="overline">{overline}</span><h1>{title}</h1><p>{description}</p></div>{action && <button className="btn primary" onClick={action}><Plus size={18} /> طلب جديد</button>}</div>; }
function orderProductSummary(order: Order) {
  const items = order.items?.length ? order.items : [order];
  return `${items[0].product} × ${items[0].quantity}${items.length > 1 ? ` · +${items.length - 1} منتج` : ''}`;
}
function OrderList({ sort, setSort, orders, onSelect, compact = false, showTracking = !compact, batchMode = false, selectedIds, onToggle }: { sort?:OrderSort; setSort?:(next:OrderSort)=>void; orders: Order[]; onSelect: (order: Order) => void; compact?: boolean; showTracking?: boolean; batchMode?: boolean; selectedIds?: Set<string>; onToggle?: (id: string) => void }) {
  function heading(label:string,descending:OrderSort,ascending:OrderSort) {
    if(!setSort)return <span>{label}</span>;
    const active=sort===descending||sort===ascending;
    const Icon=sort===descending?ArrowDown:sort===ascending?ArrowUp:ArrowUpDown;
    return <button type="button" aria-pressed={active} onClick={()=>setSort(sort===descending?ascending:descending)}>{label}<Icon size={13}/></button>
  }
  return <div className={`order-list ${compact ? 'compact' : ''}`}>
    <div className="pc-head">{heading('الطلب والتاريخ','newest','oldest')}<span>الزبون / الهاتف</span><span>الوجهة / الشحنة</span><span className="pc-product">المنتج / المسؤول</span>{heading('الإجمالي','highest_total','lowest_total')}<span>حالة الطلب</span><span>{batchMode?'':'نسخ'}</span></div>
    <div className="table-head"><span>الزبون / الطلب</span><span>رسالة الزبون</span><span>التاريخ</span><span>القيمة</span><span>الحالة</span><span /></div>
    {orders.map((order) => <div
      className={`order-row ${batchMode ? 'batch-select-row' : ''} ${selectedIds?.has(order.id) ? 'batch-selected' : ''}`} role="group" key={order.id}
      aria-label={`طلب رقم ${orderNumber(order)} للزبون ${order.customer}`}
    >
      <button type="button" className="row-open-action" aria-pressed={batchMode ? selectedIds?.has(order.id) : undefined} onClick={() => batchMode ? onToggle?.(order.id) : onSelect(order)}
        aria-label={batchMode ? `${selectedIds?.has(order.id) ? 'إلغاء تحديد' : 'تحديد'} الطلب ${orderNumber(order)}` : `فتح الطلب ${orderNumber(order)} للزبون ${order.customer}`} />
      {batchMode && <span className="batch-row-check" aria-hidden="true">{selectedIds?.has(order.id) && <Check size={16} />}</span>}
      <div className="pc-cell pc-id"><b dir="ltr">{orderNumber(order)}</b><small>{shortDate(order.createdAt)}</small></div>
      <div className="order-customer"><span className="customer-avatar">{order.customer.slice(0, 1)}</span><span>
        <strong>{order.customer}</strong>
        <span className="order-id-line"><small><b dir="ltr">{orderNumber(order)}</b></small></span>
        <span className="row-tracking"><small><b dir="ltr">{localPhone(order.phone)}</b>{Boolean(order.additionalPhones?.length) && <em className="phone-count">+{order.additionalPhones?.length} أرقام</em>}</small></span>
        <span className="order-location"><MapPin size={14} aria-hidden="true" /> {order.city}{order.area && order.area!==order.city ? `، ${order.area}` : ''}</span>
        {showTracking && order.shipmentReference && <span className="row-tracking"><small>درب السبيل <b dir="ltr">{order.shipmentReference}</b></small></span>}
        <small className="order-meta">{orderProductSummary(order)}{order.createdByName ? ` · أدخله ${order.createdByName}` : ''}</small>
      </span></div>
      <div className="pc-cell"><b title={[order.city,order.area].filter(Boolean).join('، ')}>{order.city}{order.area&&order.area!==order.city?'، '+order.area:''}</b><small>{order.shipmentReference&&!order.carrierDeletedAt?<bdi dir="ltr">#{order.shipmentReference}</bdi>:'بدون شحنة'}</small></div>
      <div className="pc-cell pc-product"><b title={orderProductSummary(order)}>{orderProductSummary(order)}</b><small>{order.createdByName||order.agentName||'—'}</small></div>
      {batchMode?<span className="row-placeholder"/>:<RowMessage order={order} open={()=>onSelect(order)}/>}
      <span className="date-cell">{shortDate(order.createdAt)}</span>
      <strong className="money-cell">{money(orderTotal(order))}
        <small className="pc-balance">{order.paymentReview?'مراجعة الدفع':['cancelled','returning','returned','released','attention'].includes(displayStage(order))?'—':order.paid>=orderTotal(order)?'مسدّد':(displayStage(order)==='delivered'?'للمطابقة ':'باقي ')+money(orderTotal(order)-order.paid)}</small></strong>
      <Status value={displayStage(order)==="attention"?"attention":order.status} carrier={order.darbStatus} />
      <ChevronLeft className="row-chevron" size={18} />
    </div>)}
  </div>;
}

function Field({ label, value, onChange, placeholder, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; type?: string }) { return <div className="field"><label>{label}</label><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} type={type} /></div>; }
function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) { const [draft, setDraft] = useState(String(value)); useEffect(() => setDraft(String(value)), [value]); return <div className="field"><label>{label}</label><input type="number" min="0" step="0.01" value={draft} onChange={(e) => { setDraft(e.target.value); onChange(Number(e.target.value || 0)); }} /></div>; }

function EditOrder({ order, actor, agents, busy, close, save }: { order: Order; actor: Actor; agents: AgentSummary[]; busy: boolean; close: () => void; save: (form: Partial<OrderInput>) => void }) {
  const [notes, setNotes] = useState(order.notes);

  if ((order.status === 'confirmed' && order.darbStatus === 'pending' && Boolean(order.shipmentReference)) ||
      (canCorrectShipment(order))) {
    return <OrderForm initial={{ ...order, warehouseProductId:order.warehouseProductId || '', warehouseVariantId:order.warehouseVariantId || '' }} carrierEdit={Boolean(order.shipmentReference)} onCreate={save} onClose={close} agents={agents} actor={actor} defaultServiceId={order.serviceId} busy={busy} />;
  }
  return <div className="confirm-layer"><section className="confirm-card" role="dialog" aria-modal="true" aria-label="تعديل الطلب"><h3>تعديل الطلب {orderNumber(order)}</h3><p>الشحنة خرجت من حالة الانتظار لدى درب السبيل؛ يمكن تعديل الملاحظات الداخلية هنا. لتغيير بيانات الشحن تواصل مع الشركة.</p><label className="field">ملاحظات<input value={notes} maxLength={500} onChange={e => setNotes(e.target.value)} /></label><div className="confirm-actions"><button className="btn ghost" onClick={close}>رجوع</button><button className="btn primary" disabled={busy} onClick={() => save({notes})}>حفظ التعديل</button></div></section></div>;
}
function OrderDetails({ onEdit, order, onClose, onAction, busy, actor, agents, resalaConfigured, suggestions, onOpenReplacement, linkedReplacement, onPrepareReplacement }: { linkedReplacement?: Order; onPrepareReplacement: () => void; suggestions?: ReplacementSuggestion[]; onOpenReplacement: (order: Order) => void; onEdit: () => void; order: Order; onClose: () => void; onAction: (action: string, data: Record<string, unknown>, success: string) => void; busy: boolean; actor: Actor; agents: AgentSummary[]; resalaConfigured: boolean }) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [showRoutes,setShowRoutes]=useState(false);
  useEffect(() => { closeButtonRef.current?.focus(); }, [order.id]);

  return <div className="drawer-layer"><button className="drawer-scrim" aria-label="إغلاق" onClick={onClose} /><section className="drawer detail-drawer" role="dialog" aria-modal="true" aria-label={`تفاصيل الطلب ${orderNumber(order)}`}><div className="drawer-head"><div><span className="overline">تفاصيل الطلب · {orderNumber(order)} <CopyButton value={orderNumber(order)} label="رقم الطلب" compact /></span><h2>{order.customer}</h2></div><button ref={closeButtonRef} className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={21} /></button></div><div className="drawer-body"><nav className="payment-jumps" aria-label="اختصارات التفاصيل">
  <button type="button" onClick={()=>document.getElementById('detail-collection-title')?.scrollIntoView({block:'start'})}>تفاصيل الدفع · {money(orderTotal(order))}</button>
  {suggestions&&<button type="button" aria-expanded={showRoutes} aria-controls="parcel-matches" onClick={()=>setShowRoutes(!showRoutes)}>{showRoutes?'إخفاء المطابقات':'إعادة توجيه الطرد'} ({suggestions.length})</button>}
 </nav>{showRoutes&&order.status === 'cancelled' && suggestions && <ReplacementSuggestions source={order} suggestions={suggestions} onOpen={onOpenReplacement} />}<ParcelTrace key={order.id+order.shipmentReference+order.darbStatus} order={order} busyAction={busy} sync={()=>onAction("syncOrder",{},"تم تحديث حالة الشحنة")}/><CallLog key={order.id+(order.followUp?.id||'')} order={order} busy={busy} onAction={onAction}/><OrderFollowUp order={order} agents={agents} status={<Status value={order.status} carrier={order.darbStatus} />} />{order.replacementOfNumber && <DetailLine label="بديل عن الطلب" value={order.replacementOfNumber} />}{actor.role === 'admin' && linkedReplacement && <button className="btn ghost full" onClick={() => onOpenReplacement(linkedReplacement)}>فتح الطلب البديل <bdi>{orderNumber(linkedReplacement)}</bdi></button>}{actor.role === 'admin' && !linkedReplacement && canReplaceReturnedOrder(order) && <div className="carrier-edit-note"><span>لو السبب خلل فني، جهّز بديل بنفس بيانات الزبون. ما ينرسلش لين تأكّد.</span><button className="btn ghost" disabled={busy} onClick={onPrepareReplacement}>مراجعة وإعادة الإرسال لنفس الزبون</button></div>}{canCorrectShipment(order) && <div className="carrier-edit-note"><span>{order.readyToRetry ? 'حُفظ التعديل. الشحنة بانتظار الإرسال إلى درب السبيل.' : /contacts\.body\.name/i.test(order.shippingError) ? 'آخر محاولة إرسال: رفض درب السبيل اسم المستلم وقتها. إذا صحّحت الاسم، أعد إرسال الشحنة بالبيانات المحفوظة.' : 'آخر محاولة إرسال: ' + order.shippingError}</span><button className="btn ghost" onClick={() => document.getElementById('retry-shipment')?.scrollIntoView({ block: 'center' })}>مراجعة وإرسال</button></div>}{order.status === 'attention' && !canCorrectShipment(order) && <div className="form-error"><CircleAlert size={18} />{order.darbStatus === 'not_found' ? 'حالة الشحنة بانتظار التحقق.' : order.shippingError || 'راجع الشحنة في لوحة درب السبيل قبل المحاولة مجددًا.'}</div>}<div className="detail-section"><h3>بيانات الطلب</h3><DetailLine label="رقم الطلب" value={orderNumber(order)} copyable /><DetailLine label="أُدخل بواسطة" value={order.createdByName || "غير مسجل"} />{order.createdByAdminOnBehalf && <DetailLine label="تسجيل نيابة عنها" value="المدير" />}<DetailLine label="المنتج 1" value={`${order.product} × ${order.quantity}`} />{order.items?.slice(1).map((item, index) => <DetailLine key={index} label={`المنتج ${index + 2}`} value={`${item.product} × ${item.quantity} · ${money(item.quantity * item.unitPrice)}`} />)}{order.sku && <DetailLine label="SKU" value={order.sku} copyable />}{order.widthCM !== undefined && <DetailLine label="القياس" value={`${order.widthCM} × ${order.heightCM} × ${order.lengthCM} سم`} />}{Boolean(order.weightKg) && <DetailLine label="الوزن التقريبي" value={`${order.weightKg} كجم`} />}<DetailLine label="رقم الهاتف الأساسي" value={localPhone(order.phone)} copyable />{order.additionalPhones?.map((number, index) => <div className="extra-phone-detail" key={`${number}-${index}`}><DetailLine label={`رقم إضافي ${index + 1}`} value={localPhone(number)} copyable /><a href={`tel:+${number.replace(/\D/g, '')}`} aria-label={`اتصال بالرقم الإضافي ${index + 1}`}><Phone size={15} /> اتصال</a></div>)}<a className="phone-call-link" href={`tel:+${order.phone.replace(/\D/g, '')}`}><Phone size={15} /> الاتصال بالزبون</a><DetailLine label="العنوان" value={`${order.city}، ${order.area}، ${order.address}`} copyable /><DetailLine label="تاريخ الطلب" value={shortDate(order.createdAt)} /><DetailLine label="طريقة الدفع" value={order.paymentMethod || "كاش"} /><DetailLine label="رسوم التوصيل" value={money(order.deliveryFee)} /><DetailLine label="رسوم رسائل رِسالة المسجلة" value={money((order.confirmationSmsCost || 0) + (order.onWaySmsCost || 0) + (order.postponementSmsCost || 0))} /><DetailLine label="الإجمالي" value={money(orderTotal(order))} strong />{order.notes && <DetailLine label="ملاحظات للمندوب" value={order.notes} />}</div><div className="detail-section"><h3>المندوبة والعمولة</h3>{actor.role === 'admin' ? <div className="field"><label htmlFor="detail-agent">المندوبة المسؤولة</label><select id="detail-agent" value={order.agentId || ''} disabled={busy || Boolean(order.commissionEarnedAt)} onChange={(e) => onAction('assignAgent', { agentId: e.target.value }, 'تم تحديث المندوبة')}><option value="">بدون مندوبة</option>{agents.filter((a) => a.enabled || a.id === order.agentId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>{order.commissionEarnedAt && <small className="field-hint">لا يمكن نقل الطلب بعد استحقاق العمولة.</small>}</div> : <DetailLine label="المندوبة" value={order.agentName || actor.name} />}<DetailLine label="قيمة العمولة" value={order.commissionEarnedAt ? money(order.commissionAmount || 15) : '15 د.ل بعد التسليم'} /><DetailLine label="الحالة" value={order.commissionPaidAt ? 'صُرفت' : order.commissionEarnedAt ? 'مستحقة ولم تُصرف' : 'بانتظار التسليم'} />{actor.role === 'admin' && order.commissionEarnedAt && !order.commissionPaidAt && <button className="btn primary full" disabled={busy} onClick={() => onAction('payCommission', {}, 'تم تسجيل صرف العمولة')}>تسجيل صرف 15 د.ل</button>}</div><Payments key={order.id+order.updatedAt} order={order} admin={actor.role==="admin"} busy={busy} run={onAction}/><div className="detail-section"><h3 id="detail-shipping-title" tabIndex={-1}>الشحن والتواصل</h3><DetailLine label="رقم التتبع" value={order.shipmentReference || 'لم يُنشأ بعد'} copyable={Boolean(order.shipmentReference)} />{Boolean(order.shipmentResendCount) && <DetailLine label="إعادة إرسال الشحنة" value={`${order.shipmentResendCount} مرة · نفس الطلب`} />}<DetailLine label="حالة درب السبيل" value={order.darbStatus === 'not_found' ? 'الحالة بانتظار التحقق' : order.carrierDeletedAt ? 'حُذفت من درب السبيل' : carrierLabel(order.darbStatus)} />{order.carrierReason && <DetailLine label="سبب حالة الشحنة" value={order.carrierReason} />}{order.shipmentReference && !order.carrierDeletedAt && order.darbStatus === 'pending' && <StickerLink current={order.shipmentReference} busy={busy} onLink={(reference) => onAction('linkShipmentReference', { reference, version: order.updatedAt }, 'رُبط ملصق درب السبيل')} />}{actor.role === 'admin' && ['cancelled', 'returned', 'delivery_failed'].includes(order.status) && <CancellationReasonEditor order={order} busy={busy} onSave={(manualCancellationReason) => onAction('updateOrder', { manualCancellationReason }, 'حُفظ سبب عدم الاستلام')} />}<SmsPanel order={order} busy={busy} resalaConfigured={resalaConfigured} onAction={onAction} />{order.shipmentReference && <button className="btn ghost full" disabled={busy} onClick={() => onAction('syncOrder', {}, 'تم تحديث حالة الشحنة')}><RefreshCw size={17} /> تحديث حالة الشحنة</button>}</div>{canCorrectShipment(order) && <RetryShipmentPanel order={order} busy={busy} onAction={onAction} />}</div><div className="drawer-footer stacked"><button className="btn ghost full" disabled={busy || order.status === 'creating'} onClick={onEdit}>تعديل الطلب</button>{canAgentTrashOrder(actor, order) && <button className="btn ghost full" disabled={busy} onClick={() => { if (window.confirm('تنقلي الطلب إلى المحذوفات؟ المدير يقدر يرجّعه.')) onAction('deleteOrder', { version: order.updatedAt }, 'نُقل الطلب إلى المحذوفات'); }}>حذف الطلب من ركن</button>}{canAgentDeletePendingShipment(actor, order) && <button className="btn ghost full" disabled={busy} onClick={() => { if (window.confirm('حذف الشحنة نهائيًا من درب السبيل ونقل الطلب إلى المحذوفات في ركن؟ استعادة سجل ركن لا ترجع الشحنة.')) onAction('deleteOrder', { version: order.updatedAt, confirmCarrierDelete: true }, 'حُذفت الشحنة ونُقل الطلب إلى المحذوفات'); }}>حذف الطلب من ركن ودرب السبيل</button>}{actor.role === 'admin' && <button className="btn ghost full" disabled={busy || order.status === 'creating'} onClick={() => { if (window.confirm(order.darbStatus === 'not_found' ? 'هل تنقل سجل الطلب إلى المحذوفات بعد مراجعة حالة الشحنة؟' : order.shipmentReference && !order.carrierDeletedAt ? 'حذف هذه الشحنة نهائيًا من درب السبيل ونقل الطلب إلى المحذوفات؟ استعادة سجل ركن لاحقًا لا تعيد الشحنة.' : 'نقل سجل الطلب إلى المحذوفات؟')) onAction('deleteOrder', {}, 'نُقل الطلب إلى المحذوفات'); }}>{order.darbStatus === 'not_found' ? 'حذف السجل من ركن' : order.shipmentReference && !order.carrierDeletedAt ? 'حذف الشحنة من درب السبيل وركن' : 'حذف سجل الطلب'}</button>}</div></section></div>;
}
function DetailLine({ label, value, strong = false, copyable = false }: { label: string; value: string; strong?: boolean; copyable?: boolean }) { return <div className="detail-line"><span>{label}</span><span className="detail-value"><b className={strong ? 'strong' : ''} dir={copyable ? 'auto' : undefined}>{value}</b>{copyable && <CopyButton value={value} label={label} compact />}</span></div>; }

function RetryShipmentPanel({ order, busy, onAction }: { order: Order; busy: boolean; onAction: (action: string, data: Record<string, unknown>, success: string) => void }) {
  const [locations, setLocations] = useState<{ city: string; areas: string[] }[]>([]);
  const [city, setCity] = useState(order.city);
  const [area, setArea] = useState(order.area);
  const [address, setAddress] = useState(order.address);
  const [error, setError] = useState('');
  useEffect(() => { api<{ city: string; areas: string[] }[]>('deliveryLocations').then(setLocations).catch((err) => setError(err instanceof Error ? err.message : 'تعذر جلب المناطق.')); }, []);
  const selected = locations.find((item) => item.city === city);
  const ready = Boolean(selected?.areas.includes(area) && address.trim());
  return <div id="retry-shipment" className="detail-section retry-panel"><h3 id="detail-retry-title" tabIndex={-1}>إصلاح الشحنة</h3><p>هذا الطلب توقف قبل إنشاء الشحنة. راجع العنوان، ثم أعد إرساله إلى درب السبيل.</p><div className="field-grid"><label className="field">المدينة<select value={selected ? city : ''} onChange={(e) => { setCity(e.target.value); setArea(''); }}><option value="">اختر المدينة</option>{locations.map((item) => <option key={item.city} value={item.city}>{item.city}</option>)}</select></label><label className="field">المنطقة<select value={ready || selected?.areas.includes(area) ? area : ''} disabled={!selected} onChange={(e) => setArea(e.target.value)}><option value="">اختر المنطقة</option>{selected?.areas.map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div><label className="field">العنوان التفصيلي<input value={address} onChange={(e) => setAddress(e.target.value)} /></label>{error && <div className="form-error">{error}</div>}<button className="btn primary full" disabled={!ready || busy} onClick={() => { if (window.confirm('سيُنشأ طلب شحن في درب السبيل وتُرسل رسالة التأكيد للزبون. تأكد من صحة البيانات.')) onAction('retryShipment', { destination: { city, area, address } }, 'تمت إعادة محاولة إنشاء الشحنة'); }}><RefreshCw size={17} /> إعادة إرسال الشحنة</button></div>;
}

function SettingsPage({ settings, resalaConfigured, smsCreditFailures, busy, onSave }: { settings: Settings; resalaConfigured: boolean; smsCreditFailures: number; busy: boolean; onSave: (settings: Settings) => void }) {
  const [form, setForm] = useState(settings); const [packages, setPackages] = useState<Package[]>([]); const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  const snapshot=JSON.stringify(settings);
  useEffect(() => setForm(JSON.parse(snapshot)), [snapshot]);
  async function load() { setLoading(true); setError(''); try { setPackages(await api<Package[]>('packages')); } catch (err) { setError(err instanceof Error ? err.message : 'تعذر جلب الباقات'); } finally { setLoading(false); } }
  return <><PageTitle overline="إعدادات الربط" title="اضبط عملك على مقاسك." description="اختر باقة التوصيل وتابع حالة اتصال الخدمات." /><div className="settings-grid"><section className="panel settings-panel"><div className="settings-head"><IconBox icon={Truck} /><div><h2>درب السبيل</h2><p>إنشاء الشحنات وتحديث حالتها تلقائيًا.</p></div><span className={`connection-dot ${error ? 'offline' : ''}`}>{error ? 'تعذر الاتصال' : packages.length ? 'تم التحقق' : 'لم يُفحص بعد'}</span></div><div className="settings-rule" /><BankEditor value={form.transfer} change={transfer=>setForm({...form,transfer})}/><label className="settings-label">باقة التوصيل الافتراضية</label><p className="settings-help">تُستخدم مع كل طلب جديد. يمكنك تغييرها متى شئت.</p><button className="btn ghost" onClick={load} disabled={loading}><RefreshCw size={17} className={loading ? 'spin' : ''} />{loading ? 'جاري الجلب…' : 'جلب باقات التوصيل'}</button>{error && <div className="form-error">{error}</div>}{packages.length > 0 && <div className="package-options">{packages.map((item) => <button key={item._id} className={form.serviceId === item._id ? 'selected' : ''} onClick={() => setForm({ ...form, serviceId: item._id })}><span className="radio-circle">{form.serviceId === item._id && <Check size={13} />}</span><span>{item.title || item.name || item._id}</span></button>)}</div>}{form.serviceId && !packages.length && <div className="selected-package"><Check size={16} /> باقة محفوظة · {form.serviceId}</div>}<button className="btn primary settings-save" disabled={busy} onClick={() => onSave(form)}>حفظ الإعدادات <ArrowLeft size={17} /></button></section><section className="panel settings-panel"><div className="settings-head"><IconBox icon={MessageCircle} tone="blue" /><div><h2>رسالة SMS</h2><p>رسالتان تلقائيتان لطمأنة الزبون.</p></div><span className={`connection-dot ${resalaConfigured && !smsCreditFailures ? '' : 'offline'}`}>{smsCreditFailures ? 'تعذّر الإرسال' : resalaConfigured ? 'القوالب جاهزة' : 'بانتظار القالبين'}</span></div><div className="settings-rule" /><div className="message-preview"><span className="message-step">01</span><div><strong>عند تأكيد الطلب</strong><p>«السلام عليكم …، ركن للأثاث. تم تأكيد طلبيتك … والإجمالي شامل التوصيل، مع كود درب السبيل.»</p></div></div><div className="message-preview"><span className="message-step">02</span><div><strong>عندما يكون في الطريق</strong><p>«ركن: طلبك في الطريق عبر درب السبيل. رقم التتبع: …»</p></div></div><label className="toggle-row"><span><strong>الرسائل التلقائية</strong><small>تُرسل من الخادم عند توفر ربط رسالة</small></span><input type="checkbox" checked={form.autoMessages} onChange={(e) => setForm({ ...form, autoMessages: e.target.checked })} /><i /></label><button type="button" className="btn ghost settings-save" disabled={busy} onClick={() => onSave(form)}>حفظ إعدادات الرسائل <Check size={16} /></button>{smsCreditFailures > 0 && <div className="settings-warning"><CircleAlert size={18} /><span>تعذّر إرسال رسائل {smsCreditFailures} طلب بسبب نقص الرصيد وقت المحاولة. راجع شحنات هذه الطلبات أولًا، ثم أعد إرسال الرسائل من تفاصيل الطلبات إذا كانت ما زالت موجودة.</span></div>}{!resalaConfigured && <div className="settings-warning"><CircleAlert size={18} /><span>يلزم إضافة مفتاح رسالة ومعرّفَي قالبَي التأكيد والطريق المعتمدين إلى إعدادات Cloudflare. الرسائل غير مرسلة حاليًا.</span></div>}</section></div><div className="security-note"><ShieldCheck size={19} /><span>مفاتيح درب السبيل ورسالة محفوظة على الخادم فقط. بيانات الطلبات متاحة بعد تسجيل الدخول برمزك الشخصي.</span></div></>;
}

createRoot(document.getElementById('root')!).render(<App />);
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));







