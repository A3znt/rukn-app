import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {stageOf} from '../shared/shipment-stage.mjs';

const bundle=await build({entryPoints:[fileURLToPath(new URL('../web/src/order-message.ts',import.meta.url))],bundle:true,write:false,platform:'node',format:'esm',target:'es2022'});
const {messageFor}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const order={id:'01',orderNumber:'SA001',customer:'اختبار',city:'طرابلس',area:'طرابلس',address:'الحي',product:'طاولة',quantity:1,unitPrice:350,deliveryFee:45,paid:100,shipmentReference:'1234567',darbStatus:'delayed',status:'confirmed',carrierReason:'خاص'};
test('Customer reply uses carrier state, balance and references without staff notes',()=>{
 const reply=messageFor(order);
 for(const part of ['SA001','1234567','تأجّل','295','395'])assert.ok(reply.includes(part));
 assert.doesNotMatch(reply,/خاص/);
 assert.match(messageFor(order,'team'),/خاص/);
 assert.doesNotMatch(messageFor(order,'address'),/خاص|295/);
});
test('No payment demands when settled, under review, cancelled or returning',()=>{
 assert.match(messageFor({...order,paid:395}),/تم سداد/);
 assert.doesNotMatch(messageFor({...order,paymentReview:true}),/295/);
 for(const darbStatus of ['cancelled','returning','returned','released','completed'])assert.doesNotMatch(messageFor({...order,darbStatus}),/295|395/);
});
test('Darb stages distinguish physical return, release, delivery and unknown codes',()=>{
 for(const [darbStatus,stage] of Object.entries({returning:'returning',released:'released',completed:'delivered',outForDelivery:'on_way',unmapped:'attention'}))assert.equal(stageOf({...order,darbStatus}),stage);
});

test('Only a verified delivery driver is shared in a delayed reply',()=>{
 const phone='0910000000';
 const reply=role=>messageFor(order,'status',{status:'delayed',handler:{role,phone}});
 assert.ok(reply('مندوب التوصيل').includes(phone));
 assert.ok(!reply('مسؤول الشحنة').includes(phone));
 assert.ok(!reply('منسّق الرحلات').includes(phone));
 assert.ok(!messageFor(order).includes('undefined'));
});
