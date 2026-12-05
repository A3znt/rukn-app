import { ordersStore } from './runtime.mjs';

const reportKey = 'carrier-sync/v1/report';
const revisionKey = (actorId) => 'carrier-sync/v1/revision/' + actorId;
const actorIdValid = (id) => id === 'admin' || /^[a-f0-9-]{36}$/i.test(String(id || ''));
export async function carrierRevision(actorId) {
  return (await ordersStore().get(revisionKey(actorId)))?.revision || '';
}
export async function syncReport() {
  return await ordersStore().get(reportKey);
}
export async function saveSyncReport(report) {
  await ordersStore().setJSON(reportKey, report);
}
export async function signalCarrierChange(order) {
  const revision = crypto.randomUUID();
  const recipients = new Set(['admin', order.agentId, order.createdById].filter(actorIdValid));
  const store = ordersStore();
  await Promise.all([...recipients].map((actorId) => store.setJSON(revisionKey(actorId), { revision })));
}
