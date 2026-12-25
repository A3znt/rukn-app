import { remindReservations } from './reservations.mjs';
import {remind} from './followup.mjs';
import { demandPlan } from '../shared/inventory.mjs';
import { listStock } from './inventory.mjs';
import { saveSyncReport, syncReport } from './carrier-sync-state.mjs';
import { darb, env, listOrders, resalaReady, sendStageSms, settings, syncOrder, syncSmsDelivery, updateOrder } from './core.mjs';
import { maybeSendMorningDigest } from './daily-review.mjs';
import { createAdminNotification } from './notifications.mjs';

// An absent page or row is never proof of deletion. Fall back to the individual lookup.
export async function shipmentIndex(orders) {
  const wanted = new Set(orders.filter(o => !o.deletedAt && !o.carrierDeletedAt && o.shipmentId).map(o => o.shipmentId));
  const index = new Map();
  if (wanted.size < 12) return index;
  const seen = new Set();
  for (let offset = 0; offset < 1000 && index.size < wanted.size;) {
    const page = await darb('GET', '/api/local/shipments/?offset=' + offset + '&limit=50');
    if (!Array.isArray(page?.results) || !page.results.length) break;
    const previous = seen.size;
    for (const row of page.results) {
      if (!row?._id) continue;
      seen.add(row._id);
      if (wanted.has(row._id)) index.set(row._id, row);
    }
    if (previous === seen.size) break;
    offset += page.results.length;
  }
  return index;
}

export function invoiceTotal(record) {
  if (!Array.isArray(record?.invoices)) return null;
  const lines = record.invoices.flatMap(i => Array.isArray(i?.items) ? i.items : [])
    .filter(i => ['product','shipping','package-charge'].includes(i?.type));
  if (!lines.length || lines.some(i => String(i.currency || 'lyd').toLowerCase() !== 'lyd' ||
    i.amount == null || !Number.isFinite(Number(i.amount)) || !Number.isFinite(Number(i.quantity ?? 1)))) return null;
  return Math.round(lines.reduce((n,i) => n + Number(i.amount) * Number(i.quantity ?? 1), 0) * 1000) / 1000;
}

export default async function handler() {
  if (!env('APP_TOKEN')) return;
  const config = await settings();
  const startedAt = new Date().toISOString();
  const orders = await listOrders();
  const previous = await syncReport();
  const retryAt = Date.parse(previous?.retryAfter || '');
  const stats = { startedAt, attempted:0, succeeded:0, failed:0, skipped:0, rateLimited:retryAt > Date.now(),
    retryAfter:retryAt > Date.now() ? new Date(retryAt).toISOString() : '' };
  let index = new Map();
  stats.invoices = {};
  stats.failedIds = [];
  if (!stats.rateLimited) {
    try { index = await shipmentIndex(orders); }
    catch (error) {
      if (error.status === 429) {
        stats.rateLimited = true;
        stats.retryAfter = new Date(Math.min(error.retryAt || Date.now()+300000, Date.now()+86400000)).toISOString();
      }
    }
  }
  async function syncOne(order) {
    try {
      if (order.deletedAt) return;
      if (order.status === 'creating') {
        const started = Date.parse(order.createdAt || '');
        if (Number.isFinite(started) && Date.now() - started > 10 * 60_000) {
          await updateOrder(order.id, { status: 'attention',
            shippingError: 'توقف إنشاء الشحنة قبل استلام رقم التتبع. تحقق من درب السبيل قبل أي إعادة إرسال.' });
          await createAdminNotification(`stalled-order:${order.id}`, { kind: 'order_attention', orderId: order.id,
            title: `طلب يحتاج مراجعة رقم ${order.orderNumber || order.id.slice(0, 8)}`,
            body: 'توقف إنشاء الشحنة. تحقق من درب السبيل قبل محاولة الإرسال مجددًا لتجنب تكرارها.' });
        }
        return;
      }
      for (const field of ['confirmationSms', 'onWaySms', 'postponementSms']) {
        const started = Date.parse(order[`${field}StartedAt`] || '');
        if (order[field] === 'sending' && Number.isFinite(started) && Date.now() - started > 5 * 60_000) {
          await updateOrder(order.id, { [field]: 'unknown' });
        }
      }
      if (order.shipmentReference && !order.carrierDeletedAt && (order.status !== 'attention' || order.darbStatus === 'not_found')) {
        if (stats.rateLimited) { stats.skipped++; return; }
        stats.attempted++;
        try {
          let invoice = null;
          const updated = await syncOrder(order.id, { requireFound: false, requireStatus: true,
            snapshot: index.get(order.shipmentId), inspect: record => { invoice = invoiceTotal(record); } });
          if (invoice !== null && updated && !updated.deletedAt) stats.invoices[order.id] = invoice;
          stats.succeeded++;
          if (!updated || updated.deletedAt || updated.carrierDeletedAt) return;
          order = updated;
        }
        catch (error) {
          stats.failed++; stats.failedIds.push(order.id);
          if (error?.status === 429) {
            stats.rateLimited = true;
            const retry = Math.max(Date.parse(stats.retryAfter) || 0, Math.min(error.retryAt || 0, Date.now() + 24 * 60 * 60_000));
            if (retry > Date.now()) stats.retryAfter = new Date(retry).toISOString();
          }
          throw error;
        }
      }
      if(order.followUp?.at) {
        try { await remind(order); } catch {console.error('Follow up reminder failed');}
      }
      if (config.autoMessages && resalaReady() && order.confirmationSms === 'needs_key' && order.shipmentReference) {
        await sendStageSms(order.id, 'confirmation');
      }
      if (config.autoMessages && resalaReady() && order.onWaySms === 'needs_key' && order.status === 'on_way') {
        await sendStageSms(order.id, 'onWay');
      }
      if (['confirmationSms','onWaySms','postponementSms'].some(field => order[field] === 'sent')) await syncSmsDelivery(order.id);
    } catch (error) {
      console.error('Shipment sync failed', order.id, error instanceof Error ? error.message : error);
    }
  }
  for (let index = 0; index < orders.length; index += 6) {
    await Promise.all(orders.slice(index, index + 6).map(syncOne));
  }
  if (!stats.failed && !stats.skipped && !stats.rateLimited && orders.length) {
    try {
      const stock=await listStock();
      if(stock.length){
        const missing=demandPlan(await listOrders(),stock).filter(row=>row.shortage>0);
        if(missing.length){
          const date=new Date(Date.now()+7200000).toISOString().slice(0,10);
          await createAdminNotification('stock-shortage:'+date,{
            kind:'stock_alert',title:'نقص في الجاهز · '+missing.length+' صنف',
            body:missing.slice(0,3).map(row=>row.name+' · ينقص '+row.shortage).join('، ')+' — راجع كميات التجهيز.'
          });
        }
      }
    }catch { console.error('Inventory review failed'); }
  }
  try { await saveSyncReport({ ...stats, finishedAt:new Date().toISOString() }); }
  catch { console.error('Could not save carrier sync report'); }
  try { await remindReservations(); } catch { console.error('Reservation reminder failed'); }
  try { await maybeSendMorningDigest(); }
  catch (error) { console.error('Morning digest failed', error instanceof Error ? error.message : error); }
}

