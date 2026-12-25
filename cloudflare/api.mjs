import {findStoredShipment} from './core.mjs';
import {verifyRedirectPair} from '../shared/parcel-redirect.mjs';
import {paymentInput,paymentLog,electronic} from './customer-payment.mjs';
import {orderDesk} from './order-desk.mjs';
import { trackParcel } from './parcel-trace.mjs';
import {followUpPatch} from './followup.mjs';
import { reservations, cancelReservation, releaseReservation, saveReservation } from './reservations.mjs';
import { ordersStore } from './runtime.mjs';
import { canSettleOrderCommission, carrierArchivedOrder } from './order-accounting.mjs';
import { carrierRevision, syncReport, signalCarrierChange } from './carrier-sync-state.mjs';
import { carrierHistory } from './carrier-history.mjs';
import { listStock, saveStock } from './inventory.mjs';
import { canCorrectShipment } from '../shared/shipment-recovery.mjs';
import { canAgentDeletePendingShipment, canAgentTrashOrder } from '../shared/order-trash.mjs';
import { removeOrder, deleteVerifiedPendingShipment, createOrder, darb, editPendingShipment, ensureValidCollection, env, json, linkShipmentReference, listDeliveryLocations, listOrders, listWarehouseProducts, quoteOrder, readOrder, resalaReady, retryShipment, sameOrigin, shippingComponents, syncSmsDelivery, sendPostponementSms,
  saveSettings, sendStageSms, settings, syncOrder, updateOrder } from './core.mjs';
import { agentSessionCookie, changeOwnAgentPassword, createAgent, getActor, listAgents, publicAgent, readAgent, resetAgentPassword, setAgentEnabled, updateAgentProfile } from './team.mjs';
import { createAdminNotification, createManualNotifications, createRecipientNotification, listNotifications, markAllNotificationsRead, markNotificationRead, removePushSubscription, savePushSubscription, testPhonePush } from './notifications.mjs';
import { dailyReviewedIds, reviewShipment, tripoliClock } from './daily-review.mjs';
import { migrateOrderCodes } from './order-codes.mjs';
import { cancelPayout, completePayout, getPayoutProfile, listPayoutRequests, openPayoutForOrder, requestPayout, savePayoutProfile } from './payouts.mjs';
import { commissionSummary, financeSummary } from './finance.mjs';
import { customerHistoryRows, customerPhoneSummary } from './customer-history.mjs';

async function notifyAdminActivity(key, order, title, actorName) {
  try {
    await createAdminNotification(`${key}:${order.id}:${order.updatedAt}`, { kind: 'order_activity', orderId: order.id,
      title: `${title} رقم ${order.orderNumber || order.id.slice(0, 8)}`,
      body: `${order.customer} · بواسطة ${actorName}` });
  } catch (error) { console.error('Order activity notification failed', order.id, error instanceof Error ? error.message : error); }
}
async function notifyAgentSafe(recipient, key, details) {
  try { await createRecipientNotification(recipient, key, details); }
  catch (error) { console.error('Agent notification failed', recipient, error instanceof Error ? error.message : error); }
}

export default async function handler(request) {
  const actor = await getActor(request);
  if (!actor) return json({ ok: false, error: 'سجّل الدخول من جديد.' }, 401);
  if (request.method !== 'POST' || !sameOrigin(request)) return json({ ok: false, error: 'طلب غير مسموح.' }, 403);
  const input = await request.json().catch(() => ({}));
  const isAdmin = actor.role === 'admin';
  const actorLabel = actor.impersonatedByAdmin ? `${actor.operator||'المدير'} نيابة عن ${actor.name}` : actor.name;
  const requireAdmin = () => { if (!isAdmin) throw new Error('هذا الإجراء متاح للمدير فقط.'); };
  const requireOwnOrder = async (id) => {
    const entry = await readOrder(id);
    if (!entry) throw new Error('الطلب غير موجود.');
    if (!isAdmin && entry.data.agentId !== actor.id && entry.data.createdById !== actor.id) throw new Error('ليس لديك صلاحية لهذا الطلب.');
    return entry;
  };
  try {
    if(['resetAgentPassword','updateAgentProfile','setAgentEnabled'].includes(input.action)){
      requireAdmin();
      const target=await readAgent(input.id);
      if(target?.manager && actor.id!=='admin')throw Error('إدارة حساب المسؤول متاحة للمالك فقط.');
    }
    switch (input.action) {
      case 'createManager': {
        if(!isAdmin||actor.id!=='admin')throw Error('إضافة مسؤول متاحة للمالك فقط.');
        return json({ok:true,data:await createAgent(input.agent||{},true)});
      }
      case 'bootstrap': {
        const shippingRevision = await carrierRevision(isAdmin?'admin':actor.id);
        const allOrders = await listOrders();
        const orders = isAdmin ? allOrders : allOrders.filter((order) => order.agentId === actor.id || order.createdById === actor.id);
        const assignedOrders = isAdmin ? allOrders : allOrders.filter((order) => order.agentId === actor.id);
        const team = isAdmin ? await listAgents() : [];
        const agents = team.filter(a=>!a.manager);
        const devices = isAdmin ? (await ordersStore().listValues({ prefix: 'push/' })).filter(d => d.value?.subscription) : [];
        const walletEntries = isAdmin ? [] : assignedOrders.filter((order) => !order.deletedAt || order.commissionEarnedAt || order.commissionPaidAt).map((order) => ({
          orderId: order.id, orderNumber: order.orderNumber, customer: order.customer,
          product: order.items?.length > 1 ? `${order.product} + ${order.items.length - 1} منتج` : order.product,
          status: order.status, createdAt: order.createdAt, deletedAt: order.deletedAt || '', retainedCommission: carrierArchivedOrder(order),
          commissionAmount: Number(order.commissionAmount || 0), commissionEarnedAt: order.commissionEarnedAt || '',
          commissionPaidAt: order.commissionPaidAt || '',
        }));
        return json({ ok: true, data: { actor, reservations: await reservations(actor), shippingRevision, shippingReport: isAdmin ? await syncReport() : null, orders: orders.filter(o => !o.deletedAt), settings: await settings(), resalaConfigured: resalaReady(),
          notifications: await listNotifications(actor.id), vapidPublicKey: env('VAPID_PUBLIC_KEY'),
          managers: actor.id==='admin'?team.filter(a=>a.manager).map(publicAgent):[],
          agents: agents.map((agent) => ({ ...publicAgent(agent), devices: devices.filter(d => d.value.agentId === agent.id).length, ...commissionSummary(allOrders.filter((order) => order.agentId === agent.id)) })),
          commission: commissionSummary(assignedOrders), walletEntries,
          payoutProfile: isAdmin ? null : await getPayoutProfile(actor.id),
          payoutRequests: await listPayoutRequests(isAdmin ? '' : actor.id),
          finance: isAdmin ? financeSummary(allOrders) : null,
          dailyReviewDate: tripoliClock().date, dailyReviewedIds: isAdmin ? await dailyReviewedIds() : [] } });
      }
      case 'markNotificationRead':
        return json({ ok: true, data: await markNotificationRead(actor.id, input.id) });
      case 'markAllNotificationsRead':
        return json({ ok: true, data: await markAllNotificationsRead(actor.id) });
      case 'notifications':
        return json({ ok: true, data: await listNotifications(actor.id) });
      case 'shippingPulse':
        return json({ ok: true, data: { shippingRevision: await carrierRevision(isAdmin?'admin':actor.id), shippingReport: isAdmin ? await syncReport() : null,
          notifications: await listNotifications(actor.id) } });
      case 'orderDesk': return json({ok:true,data:await orderDesk(actor,input,requireOwnOrder)});
      case 'checkRedirect': {
        const {data:source}=await requireOwnOrder(input.id);
        const {data:target}=await requireOwnOrder(input.targetId);
        const data=await verifyRedirectPair(source,target,await listOrders(),findStoredShipment);
        return json({ok:true,data});
      }
      case 'trackParcel': {
        const { data } = await requireOwnOrder(input.id);
        return json({ok:true,data:await trackParcel(data)});
      }
      case 'carrierHistory': {
        const { data } = await requireOwnOrder(input.id);
        return json({ ok: true, data: await carrierHistory(data) });
      }
      case 'testPhonePush':
        return json({ ok: true, data: await testPhonePush(actor.id) });
      case 'savePushSubscription':
        return json({ ok: true, data: await savePushSubscription(actor.id, input.subscription) });
      case 'removePushSubscription':
        return json({ ok: true, data: await removePushSubscription(actor.id, input.endpoint) });
      case 'sendNotification': {
        requireAdmin();
        const recipient = String(input.recipient || '');
        const agents = await listAgents();
        const recipients = recipient === 'team' ? ['admin', ...agents.filter((agent) => agent.enabled).map((agent) => agent.id)]
          : recipient === 'all' ? agents.filter((agent) => agent.enabled&&!agent.manager).map((agent) => agent.id)
          : recipient === 'admin' ? [actor.id] : recipient === 'owner' ? ['admin'] : agents.some((agent) => agent.id === recipient && agent.enabled) ? [recipient] : [];
        if (!recipients.length) throw new Error('اختر مستلمًا متاحًا.');
        return json({ ok: true, data: await createManualNotifications(recipients, input.title, input.body) });
      }
      case 'savePayoutProfile': {
        if (isAdmin) throw new Error('بيانات السحب تخص حساب المندوبة.');
        return json({ ok: true, data: await savePayoutProfile(actor.id, input.profile) });
      }
      case 'requestPayout': {
        if (isAdmin) throw new Error('طلب السحب متاح للمندوبات فقط.');
        return json({ ok: true, data: await requestPayout(actor, await listOrders()) });
      }
      case 'completePayout': {
        requireAdmin();
        return json({ ok: true, data: await completePayout(input.id, input.transferReference, readOrder, updateOrder) });
      }
      case 'cancelPayout':
        return json({ ok: true, data: await cancelPayout(input.id, actor) });
      case 'trash':
        requireAdmin();
        return json({ ok: true, data: (await listOrders()).filter(o => o.deletedAt) });
      case 'customerPhoneHistory':
        return json({ ok: true, data: customerPhoneSummary(await listOrders(), input.phone) });
      case 'customerHistory':
        requireAdmin();
        return json({ ok: true, data: customerHistoryRows(await listOrders()) });
      case 'deleteOrder': {
        let saved;
        if (isAdmin) {
          saved = await removeOrder(input.id);
        } else {
          const entry = await requireOwnOrder(input.id);
          const { data, etag } = entry;
          if (!input.version || data.updatedAt !== input.version) throw new Error('تغيّر الطلب. افتحي تفاصيله مجددًا.');
          if (canAgentTrashOrder(actor, data)) {
            saved = await updateOrder(input.id, { deletedAt: new Date().toISOString() }, etag);
          } else if (canAgentDeletePendingShipment(actor, data)) {
            if (input.confirmCarrierDelete !== true) throw new Error('أكّدي حذف الشحنة من درب السبيل أولًا.');
            saved = await deleteVerifiedPendingShipment(entry);
          } else {
            throw new Error('تقدري تحذفي طلبيتك غير المشحونة أو الشحنة اللي ما زالت قيد الانتظار، بدون تحصيل أو عمولة.');
          }
        }
        await notifyAdminActivity('deleted', saved, 'حُذف الطلب', actorLabel);
        return json({ ok: true, data: saved });
      }
      case 'restoreOrder': {
        requireAdmin();
        const { data, etag } = await requireOwnOrder(input.id);
        if (data.status === 'creating') throw new Error('انتظر اكتمال إنشاء الشحنة.');
        const saved = await updateOrder(input.id, { deletedAt: '' }, etag);
        await notifyAdminActivity('restored', saved, 'استُعيد الطلب', actorLabel);
        return json({ ok: true, data: saved });
      }
      case 'editOrder': {
        const { data, etag } = await requireOwnOrder(input.id);
        if (data.updatedAt !== input.version || data.deletedAt || data.status === 'creating') throw new Error('تغير الطلب. افتح تفاصيله مجددًا.');
        const form = input.order || {};
        if(form.paid!==undefined&&Number(form.paid)!==Number(data.paid||0))throw Error('سجّل الدفعة من قسم التحصيل في تفاصيل الطلب.');
        if (data.shipmentReference && data.status === 'confirmed' && data.darbStatus === 'pending') {
          const saved = await editPendingShipment(input.id, form, input.version, isAdmin,actorLabel);
          await notifyAdminActivity('edited', saved, 'عُدّل الطلب', actorLabel);
          return json({ ok: true, data: saved });
        }
        const patch = { notes: String(form.notes || '').trim().slice(0, 500) };
        if (canCorrectShipment(data)) {
          const { clean, service, estimate, deliveryFee } = await quoteOrder({ ...data, ...form });
          Object.assign(patch, clean, { serviceId: service, deliveryFee, shippingPrice: estimate, shippingError: '', readyToRetry: true });
          if (clean.customer !== data.customer || clean.phone !== data.phone ||
            JSON.stringify(clean.additionalPhones) !== JSON.stringify(data.additionalPhones || [])) {
            patch.contactId = '';
            patch.contactIds = [];
          }
          if (!isAdmin) patch.paid = data.paid;
          ensureValidCollection(patch.paid,clean.unitPrice,clean.quantity,deliveryFee,clean.items);
          Object.assign(patch,paymentLog(data,patch.paid,actorLabel,patch.paymentMethod));
        }
        const saved = await updateOrder(input.id, patch, etag);
        await notifyAdminActivity('edited', saved, 'عُدّل الطلب', actorLabel);
        return json({ ok: true, data: saved });
      }
      case 'packages': {
        const data = await darb('GET', '/api/local/service/rates/public/');
        return json({ ok: true, data: Array.isArray(data) ? data : data?.results || [] });
      }
      case 'deliveryLocations':
        return json({ ok: true, data: await listDeliveryLocations() });
      case 'warehouseProducts':
        return json({ ok: true, data: await listWarehouseProducts() });
      case 'listStock':
        return json({ ok: true, data: (await listStock()).map(row=>isAdmin?row:{...row,history:undefined}) });
      case 'saveStock':
        requireAdmin();
        return json({ ok: true, data: await saveStock(input.stock) });
      case 'quoteOrder': {
        const { service, deliveryFee, estimate } = await quoteOrder(input.order || {});
        return json({ ok: true, data: { serviceId: service, deliveryFee, components: shippingComponents(estimate) } });
      }
      case 'saveSettings':
        requireAdmin();
        return json({ ok: true, data: await saveSettings(input.settings || {}) });
      case 'migrateOrderCodes':
        requireAdmin();
        return json({ ok: true, data: await migrateOrderCodes(await listOrders(), await listAgents()) });
      case 'cancelReservation':
        return json({ok:true,data:await cancelReservation(input,actor)});
      case 'saveReservation':
      case 'releaseReservation':
      case 'createOrder': {
        const requestedId = isAdmin ? String(input.order?.agentId || '') : actor.id;
        const agent = requestedId ? await readAgent(requestedId) : null;
        if (requestedId && (!agent || !agent.enabled || agent.manager)) throw new Error('المندوبة المختارة غير متاحة.');
        if (input.action==='saveReservation') return json({ok:true,data:await saveReservation(input,actor,requestedId)});
        if (input.action==='createOrder' && /^[a-f0-9-]{36}$/.test(input.order?.id) && await ordersStore().get('reservations/'+input.order.id)) {
          throw Error('هذا الطلب محجوز. افتحه من قائمة الحجوزات.');
        }
        const order = input.action==='releaseReservation'
          ? await releaseReservation(input,actor,creator=>createOrder(input.order,agent,creator))
          : await createOrder(input.order || {}, agent, actor);
        if (!isAdmin && order.agentId !== actor.id) throw new Error('معرّف الطلب مستخدم. أنشئي طلبًا جديدًا.');
        try {
          await createAdminNotification(`new-order:${order.id}`, { kind: 'new_order', orderId: order.id,
            title: `${actor.impersonatedByAdmin ? `المدير سجّل نيابة عن ${actor.name}` : actor.manager ? actor.name+' سجّل' : isAdmin ? 'سجّلت' : `${order.createdByName || 'المندوبة'} سجّلت`} طلبًا رقم ${order.orderNumber}`,
            body: `${order.customer} · ${order.city} · ${order.product}${order.items?.length > 1 ? ` + ${order.items.length - 1} منتج` : ''}${order.shipmentReference ? ` · درب السبيل ${order.shipmentReference}` : ' · الشحنة تحتاج مراجعة'}`,
            phone: order.phone, shipmentReference: order.shipmentReference });
        } catch (error) { console.error('New order notification failed', order.id, error instanceof Error ? error.message : error); }
        return json({ ok: true, data: order });
      }
      case 'reviewShipment': {
        requireAdmin();
        await requireOwnOrder(input.id);
        return json({ ok: true, data: await reviewShipment(input.id) });
      }
      case 'saveFollowUp': {
        const entry=await requireOwnOrder(input.id);
        const saved=await updateOrder(input.id,followUpPatch(entry.data,input,actorLabel),entry.etag);
        await signalCarrierChange(saved);
        return json({ok:true,data:saved});
      }
      case 'addPayment': {
        requireAdmin();
        const {data:o,etag}=await requireOwnOrder(input.id);
        const paid=paymentInput(o,input);
        ensureValidCollection(paid,o.unitPrice,o.quantity,o.deliveryFee,o.items);
        const paymentMethod=input.method==='كاش'?'كاش':electronic;
        const pending=o.shipmentReference&&o.status==='confirmed'&&o.darbStatus==='pending';
        const saved=pending?await editPendingShipment(input.id,{paid,paymentMethod},input.version,true,actorLabel,true):
          await updateOrder(input.id,{paid,paymentMethod,...paymentLog(o,paid,actorLabel,paymentMethod),paymentReview:Boolean(o.shipmentReference&&!['returned','cancelled','delivered'].includes(o.status))},etag);
        await notifyAdminActivity('collection',saved,input.reverse?'عُكست دفعة':'سُجّلت دفعة',actorLabel);
        return json({ok:true,data:saved});
      }
      case 'updateOrder': {
        requireAdmin();
        const entry = await requireOwnOrder(input.id);
        const patch = {};
        if (input.paid !== undefined) {
          const paid = Number(input.paid);
          if (!Number.isFinite(paid) || paid < 0 || paid > 10000000) throw new Error('المبلغ غير صحيح.');
          ensureValidCollection(paid, Number(entry.data.unitPrice || 0), Number(entry.data.quantity || 0), Number(entry.data.deliveryFee || 0), entry.data.items);
          if(entry.data.shipmentReference||['cancelled','returned'].includes(entry.data.status))throw Error('استخدم تسجيل دفعة من تفاصيل الطلب.');
          Object.assign(patch,{paid},paymentLog(entry.data,paid,actorLabel,entry.data.paymentMethod));
        }
        if (input.manualCancellationReason !== undefined) {
          if (!['cancelled', 'returned', 'delivery_failed'].includes(entry.data.status)) throw new Error('سبب الإلغاء أو التعذر يُسجل للطلبات الملغية أو الراجعة فقط.');
          const reason = String(input.manualCancellationReason || '').trim();
          if (reason.length > 280) throw new Error('سبب الإلغاء طويل جدًا.');
          patch.manualCancellationReason = reason;
        }
        if (input.status !== undefined) throw new Error('حالة الشحنة تأتي من درب السبيل. حدّث حالة الشحنة.');
        const saved = await updateOrder(input.id, patch,entry.etag);
        if (patch.paid !== undefined && Number(entry.data.paid || 0) !== patch.paid) {
          await notifyAdminActivity('collection', saved, 'تحدّث تحصيل الطلب', actorLabel);
        }
        return json({ ok: true, data: (await readOrder(input.id))?.data || saved });
      }
      case 'syncOrder': {
        await requireOwnOrder(input.id);
        await syncOrder(input.id);
        return json({ ok: true, data: await syncSmsDelivery(input.id) });
      }
      case 'linkShipmentReference': {
        const { data } = await requireOwnOrder(input.id);
        const saved = await linkShipmentReference(input.id, input.reference, input.version);
        if (saved.shipmentReference !== data.shipmentReference) await notifyAdminActivity('sticker-linked', saved, 'رُبط ملصق درب السبيل', actorLabel);
        return json({ ok: true, data: saved });
      }
      case 'retryShipment': {
        await requireOwnOrder(input.id);
        return json({ ok: true, data: await retryShipment(input.id, input.destination || {}) });
      }
      case 'retryMessage': {
        let entry = await requireOwnOrder(input.id);
        const stage = input.stage === 'onWay' ? 'onWay' : input.stage === 'postponed' ? 'postponed' : 'confirmation';
        const field = stage === 'onWay' ? 'onWaySms' : stage === 'postponed' ? 'postponementSms' : 'confirmationSms';
        if (!entry.data.shipmentReference || entry.data.carrierDeletedAt || entry.data.darbStatus === 'not_found') {
          throw new Error('إرسال الرسالة موقوف حتى يتأكد ركن من حالة الشحنة.');
        }
        if (stage === 'onWay' && !['on_way', 'delivered'].includes(entry.data.status)) throw new Error('رسالة الطريق متاحة بعد خروج الشحنة للتوصيل.');
        if (stage === 'postponed' && (entry.data.status !== 'postponed' || !entry.data.carrierReason)) throw new Error('رسالة التأجيل تحتاج سببًا من درب السبيل.');
        if (!['pending', 'needs_key', 'failed'].includes(entry.data[field])) throw new Error('راجع حالة الرسالة في رِسالة قبل محاولة ثانية؛ قد تكون وصلت بالفعل.');
        if (env('DARB_API_KEY')) {
          await syncOrder(input.id, { requireFound: true });
          entry = await requireOwnOrder(input.id);
          if (entry.data.deletedAt || entry.data.carrierDeletedAt) throw new Error('نُقل الطلب إلى محذوفات ركن؛ لم تُرسل رسالة.');
          if (entry.data.darbStatus === 'not_found') throw new Error('إرسال الرسالة موقوف حتى يتأكد ركن من حالة الشحنة.');
          if (stage === 'postponed' && (entry.data.status !== 'postponed' || !entry.data.carrierReason)) throw new Error('حالة الشحنة تغيرت أو سبب التأجيل غير متاح.');
        }
        if (stage === 'postponed') return json({ ok: true, data: await sendPostponementSms(input.id,
          { kind: 'postponed', reason: entry.data.carrierReason, eventId: entry.data.postponementSmsEventId || '' }, { force: true }) });
        if (entry.data[field] === 'failed') await updateOrder(input.id, { [field]: 'pending', [`${field}Error`]: '' }, entry.etag);
        return json({ ok: true, data: await sendStageSms(input.id, stage) });
      }
      case 'createAgent':
        requireAdmin();
        return json({ ok: true, data: await createAgent(input.agent || {}) });
      case 'resetAgentPassword':
        requireAdmin();
        return json({ ok: true, data: await resetAgentPassword(input.id, input.password) });
      case 'changeMyPassword': {
        if (actor.id==='admin' || actor.impersonatedByAdmin) throw new Error('استخدم حسابك الشخصي لتغيير كلمة المرور.');
        const agent = await changeOwnAgentPassword(actor.id, input.currentPassword, input.newPassword);
        const response = json({ ok: true, data: { changed: true } });
        response.headers.append('Set-Cookie', agentSessionCookie(agent));
        return response;
      }
      case 'updateAgentProfile':
        requireAdmin();
        return json({ ok: true, data: await updateAgentProfile(input.id, input.agent) });
      case 'setAgentEnabled':
        requireAdmin();
        return json({ ok: true, data: await setAgentEnabled(input.id, input.enabled) });
      case 'assignAgent': {
        requireAdmin();
        const entry = await requireOwnOrder(input.id);
        const agent = input.agentId ? await readAgent(input.agentId) : null;
        if (input.agentId && (!agent || !agent.enabled || agent.manager)) throw new Error('المندوبة المختارة غير متاحة.');
        if (entry.data.commissionEarnedAt && (agent?.id || '') !== entry.data.agentId) throw new Error('لا يمكن نقل الطلب بعد استحقاق العمولة.');
        const saved = await updateOrder(input.id, { agentId: agent?.id || '', agentName: agent?.name || '' });
        await notifyAdminActivity('assigned', saved, 'تغيّرت مندوبة الطلب', actorLabel);
        if (agent && agent.id !== entry.data.agentId) await notifyAgentSafe(agent.id, `assigned:${saved.id}:${agent.id}`, {
          kind: 'order_activity', orderId: saved.id, title: `أُسندت لك طلبية ${saved.orderNumber}`,
          body: `${saved.customer} · ${saved.city} · درب السبيل ${saved.shipmentReference || 'بانتظار الشحنة'}`,
          phone: saved.phone, shipmentReference: saved.shipmentReference });
        return json({ ok: true, data: saved });
      }
      case 'payCommission': {
        requireAdmin();
        const entry = await requireOwnOrder(input.id);
        if (entry.data.status !== 'delivered' || !entry.data.commissionEarnedAt || !entry.data.agentId) throw new Error('العمولة لا تُستحق إلا بعد التسليم.');
        if (entry.data.commissionPaidAt) throw new Error('هذه العمولة مسجلة كمدفوعة بالفعل.');
        if (await openPayoutForOrder(input.id)) throw new Error('هذه العمولة ضمن طلب سحب قائم. أكمل طلب السحب من المالية.');
        const saved = await updateOrder(input.id, { commissionPaidAt: new Date().toISOString() });
        await notifyAdminActivity('commission', saved, 'صُرفت عمولة الطلب', actorLabel);
        await notifyAgentSafe(saved.agentId, `commission-paid:${saved.id}`, { kind: 'payout_paid', orderId: saved.id,
          title: `صُرفت عمولة ${saved.orderNumber}`, body: `${Number(saved.commissionAmount || 0)} د.ل · تم تسجيل الصرف في ركن.`,
          phone: saved.phone, shipmentReference: saved.shipmentReference });
        return json({ ok: true, data: saved });
      }
      case 'payAgentCommissions': {
        requireAdmin();
        const agent = await readAgent(input.agentId);
        if (!agent) throw new Error('حساب المندوبة غير موجود.');
        const unpaid = (await listOrders()).filter((order) => order.agentId === agent.id && canSettleOrderCommission(order));
        if (!unpaid.length) throw new Error('لا توجد عمولات مستحقة للصرف.');
        if ((await listPayoutRequests(agent.id)).some((request) => ['pending', 'processing'].includes(request.status)))
          throw new Error('توجد طلبات سحب قيد المراجعة. أكملها من المالية أولًا.');
        let count = 0;
        let amount = 0;
        for (const order of unpaid) {
          const latest = (await readOrder(order.id))?.data;
          if (!latest || !canSettleOrderCommission(latest)) continue;
          const saved = await updateOrder(order.id, { commissionPaidAt: new Date().toISOString() });
          await notifyAdminActivity('commission', saved, 'صُرفت عمولة الطلب', actorLabel);
          count += 1;
          amount += Number(order.commissionAmount || 0);
        }
        if (!count) throw new Error('تغيرت حالة الطلبات قبل الصرف. حدّث الصفحة وراجع المستحقات.');
        await notifyAgentSafe(agent.id, `commission-bulk:${new Date().toISOString()}`, { kind: 'payout_paid',
          title: 'صُرفت عمولاتك', body: `${amount} د.ل عن ${count} طلبية مسلّمة. راجعي محفظتك للتفاصيل.` });
        return json({ ok: true, data: { count, amount } });
      }
      default:
        return json({ ok: false, error: 'إجراء غير معروف.' }, 400);
    }
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : 'تعذر تنفيذ الطلب.' }, 400);
  }
}

