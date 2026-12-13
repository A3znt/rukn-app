import test from 'node:test';
import assert from 'node:assert/strict';
import { parcelTrace } from '../cloudflare/parcel-trace.mjs';

const order={shipmentReference:'T100',shipmentId:'ship',phone:'0910000000'};
const parcel={reference:'T100',_id:'ship',status:'delayed',
 handler:{_id:'h',fname:'اختبار',lname:'مندوب طرابلس',phone:'+218920000000'},
 handlerAccount:{name:'فرع التجميع',phone:'0930000000',email:'hidden'},
 timeline:[{type:'assigned',timestamp:'2026-12-01T00:00:00Z',phone:'0930000000'},
 {type:'info',timestamp:'2026-12-02T00:00:00Z',isPrivate:true,remarks:'hidden'},
 {type:'delayed',timestamp:'2026-12-03T00:00:00Z',remarks:'hidden'}]};

test('only the matched handler phone is shown, never event, customer or office numbers',()=>{
 const t=parcelTrace(order,{results:[parcel]});
 assert.equal(t.handler.phone,'0920000000');
 assert.equal(t.handler.role,'مندوب التوصيل');
 assert.equal(t.office,'فرع التجميع');
 assert.equal(t.rows.length,2);
 assert.doesNotMatch(JSON.stringify(t),/hidden|0930000000/);
 for(const phone of [order.phone,'+218930000000','invalid',undefined]){
  assert.equal(parcelTrace(order,{...parcel,handler:{...parcel.handler,phone}}).handler.phone,'');
 }
 assert.equal(parcelTrace(order,{...parcel,handler:null}).handler,null);
 assert.equal(parcelTrace(order,{...parcel,handler:{...parcel.handler,lname:'منسق رحلات'}}).handler.role,'منسّق الرحلات');
});
test('only explicit public marker is mapped, never the destination or warehouse',()=>{
 const point={type:'completed',timestamp:'2026-12-04T12:01:00Z',locationMarker:{lat:32,long:13}};
 const trace=e=>parcelTrace(order,{...parcel,from:{locationMarker:point.locationMarker},timeline:[...parcel.timeline,e]});
 assert.equal(trace(point).marker.lng,13);
 assert.equal(trace(point).marker.label,'تم التسليم');
 assert.equal(trace({...point,isPrivate:true}).marker,null);
 assert.equal(trace({...point,locationMarker:{lat:100,long:500}}).marker,null);
 assert.equal(trace({...point,locationMarker:{lat:0,long:0}}).marker,null);
});
test('tracking refuses ambiguity or a stale reference',()=>{
 for(const record of [{...parcel,_id:'other'},{...parcel,reference:'old'},[parcel,parcel],{...parcel,status:'deleted'}])
  assert.throws(()=>parcelTrace(order,record));
});
