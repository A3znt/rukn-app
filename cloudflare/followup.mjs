import {createRecipientNotification} from './notifications.mjs';
export function followUpPatch(order,input,by,now=Date.now()){
  if(order.deletedAt||order.carrierDeletedAt||!['postponed','delivery_failed'].includes(order.status)) throw Error('لم تعد الطلبية مؤجلة أو متعذّرة.');
  if((order.followUp?.id||'')!==input.previousId)throw Error('تغيّرت المتابعة. حدّث الطلب أولًا.');
  const note=String(input.note||'').trim();
  if(!note||note.length>240)throw Error('اكتب نتيجة المتابعة في 240 حرفًا أو أقل.');
  const at=String(input.at||'');
  const time=Date.parse(at+'+02:00');
  if(at&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at)||!Number.isFinite(time)||time<=now||time>now+90*86400000||new Date(time+7200000).toISOString().slice(0,16)!==at))throw Error('اختر موعدًا قادمًا خلال 90 يومًا بتوقيت ليبيا.');
  const followUp={id:crypto.randomUUID(),note,at,by,createdAt:new Date(now).toISOString()};
  return {followUp,followUpHistory:[order.followUp,...(order.followUpHistory||[])].filter(Boolean).slice(0,9)};
}
export async function remind(order,now=Date.now()){
  const f=order.followUp;
  if(!f?.at||order.deletedAt||order.carrierDeletedAt||!['postponed','delivery_failed'].includes(order.status)||!(Date.parse(f.at+'+02:00')<=now))return;
  for(const recipient of new Set(['admin',order.createdById||order.agentId])){
    if(recipient!=='admin'&&!/^[a-f0-9-]{36}$/i.test(recipient||''))continue;
    await createRecipientNotification(recipient,'follow-up:'+order.id+':'+f.id,{
      kind:'follow_up',orderId:order.id,title:'موعد متابعة · '+(order.orderNumber||order.shipmentReference),
      body:[order.city,order.area,order.carrierReason].filter(Boolean).join(' · '),phone:order.phone,shipmentReference:order.shipmentReference});
  }
}
