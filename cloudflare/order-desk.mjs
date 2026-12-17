import {ordersStore} from './runtime.mjs';
import {needsPacking} from '../shared/inventory.mjs';

const stages=new Set('all creating confirmed processing on_way postponed delivery_failed delivered returned cancelled attention booked returning released'.split(' '));
function viewOf(value){
 const {scope,filter,sort}=value||{};
 const name=String(value?.name||'').trim();
 if(!name||name.length>36||!scope||!stages.has(filter)||!['city','newest','oldest','highest_total','lowest_total'].includes(sort))throw Error('راجع اسم العرض وحالة الطلب.');
 const clean={};
 for(const key of ['city','carrier','agent','source','from','to','payment','task']){
   const v=scope[key]??'';
   if(typeof v!=='string'||v.length>120)throw Error('قيمة التصفية غير صالحة.');
   clean[key]=v;
 }
 for(const date of [clean.from,clean.to]){
   if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw Error('تاريخ غير صالح.');
 }
 if(clean.to&&clean.from>clean.to)throw Error('راجع ترتيب التاريخين.');
 if(![0,1,7,30].includes(scope.days)||!['','due','sms','packing','balance'].includes(clean.task))throw Error('راجع الفترة والفئة.');
 return {name,sort,filter,scope:{...clean,source:'',active:scope.active===true,days:scope.days}};
}

export async function orderDesk(actor,input,requireOwnOrder){
 const key='order-desk/'+actor.id;
 const store=ordersStore();
 const entry=await store.getWithMetadata(key);
 const desk=entry?.data||{views:[],marks:{},revision:''};
 for(const view of desk.views)view.scope.source='';
 if(!input.operation)return desk;
 if(input.revision!==desk.revision)throw Error('تغيّرت القائمة على جهاز آخر. حدّثها وأعد المحاولة.');
 if(input.operation==='save'){
   const view=viewOf(input.view);
   if(desk.views.some(v=>v.name===view.name))throw Error('هذا الاسم مستخدم. اختر اسمًا آخر.');
   if(desk.views.length>=24)throw Error('وصلت إلى 24 عرضًا. احذف عرضًا قديمًا أولًا.');
   desk.views.push(view);
 }else if(input.operation==='remove'){
   desk.views=desk.views.filter(v=>v.name!==input.name);
 }else if(input.operation==='mark'){
   const {data:o}=await requireOwnOrder(input.id);
   if(!o?.updatedAt||o.updatedAt!==input.version||!needsPacking(o)||typeof input.checked!=='boolean')throw Error('تغيّر الطلب. حدّث الطلبات قبل التأشير.');
   delete desk.marks[o.id];
   if(input.checked)desk.marks[o.id]=o.updatedAt;
   desk.marks=Object.fromEntries(Object.entries(desk.marks).slice(-2000));
 }else throw Error('إجراء غير متاح.');
 desk.revision=crypto.randomUUID();
 const saved=await store.setJSON(key,desk,entry?{onlyIfMatch:entry.etag}:{onlyIfNew:true});
 if(!saved.modified)throw Error('تغيّرت القائمة. حدّثها وأعد المحاولة.');
 return desk;
}
