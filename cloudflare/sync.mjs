import { saveSyncReport, syncReport } from './carrier-sync-state.mjs';
import { env, listOrders, resalaReady, sendStageSms, settings, syncOrder, syncSmsDelivery, updateOrder } from './core.mjs';
import { maybeSendMorningDigest } from './daily-review.mjs';
import { createAdminNotification } from './notifications.mjs';

export default async function handler() {
  if (!env('APP_TOKEN')) return;
  const config = await settings();
  const startedAt = new Date().toISOString();
  const orders = await listOrders();
  const previous = await syncReport();
  const retryAt = Date.parse(previous?.retryAfter || '');
  const stats = { startedAt, attempted:0, succeeded:0, failed:0, skipped:0, rateLimited:retryAt > Date.now(),
    retryAfter:retryAt > Date.now() ? new Date(retryAt).toISOString() : '' };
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
          const updated = await syncOrder(order.id, { requireFound: false, requireStatus: true });
          stats.succeeded++;
          if (!updated || updated.deletedAt || updated.carrierDeletedAt) return;
          order = updated;
        }
        catch (error) {
          stats.failed++;
          if (error?.status === 429) {
            stats.rateLimited = true;
            const retry = Math.max(Date.parse(stats.retryAfter) || 0, Math.min(error.retryAt || 0, Date.now() + 24 * 60 * 60_000));
            if (retry > Date.now()) stats.retryAfter = new Date(retry).toISOString();
          }
          throw error;
        }
      }
      if (config.autoMessages && resalaReady() && order.confirmationSms === 'needs_key' && order.shipmentReference) {
        await sendStageSms(order.id, 'confirmation');
      }
      if (config.autoMessages && resalaReady() && order.onWaySms === 'needs_key' && order.status === 'on_way') {
        await sendStageSms(order.id, 'onWay');
      }
      await syncSmsDelivery(order.id);
    } catch (error) {
      console.error('Shipment sync failed', order.id, error instanceof Error ? error.message : error);
    }
  }
  for (let index = 0; index < orders.length; index += 6) {
    await Promise.all(orders.slice(index, index + 6).map(syncOne));
  }
  try { await saveSyncReport({ ...stats, finishedAt:new Date().toISOString() }); }
  catch { console.error('Could not save carrier sync report'); }
  try { await maybeSendMorningDigest(); }
  catch (error) { console.error('Morning digest failed', error instanceof Error ? error.message : error); }
}

