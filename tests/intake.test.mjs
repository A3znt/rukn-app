import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['web/src/intake.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {extractOrder,loadDraft,saveDraft,clearDrafts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const locations=[{city:'طرابلس',areas:['عين زارة','طرابلس']}];
const product={name:'طاولة كومبو',variants:[{id:'v',sku:'COMBO-1'}],id:'p',isPublished:true,salePrice:350};
test('Arabic intake uses local catalog price and normalizes both phone formats',()=>{
 const result=extractOrder('محمد علي\n+218 91 234 5678\n٠٩٢٢٣٤٥٦٧٨\nطرابلس عين زارة\nالعنوان: بجانب المدرسة\nطاولة كومبو عدد ٢ سعر 1',locations,[product]);
 assert.equal(result.customer,'محمد علي');assert.equal(result.phone,'0912345678');assert.deepEqual(result.additionalPhones,['0922345678']);
 assert.equal(result.address,'بجانب المدرسة');assert.equal(result.area,'عين زارة');assert.equal(result.item.quantity,2);assert.equal(result.item.unitPrice,350);
});
test('ambiguous city, duplicate products and multiple variants require manual choices',()=>{
 const message='طرابلس بنغازي طاولة كومبو';
 assert.equal(extractOrder(message,[...locations,{city:'بنغازي',areas:[]}],[product]).city,'');
 for(const ps of [[product,product],[{...product,isBlocked:true}],[{...product,variants:[{},{}]}]])assert.equal(extractOrder(message,locations,ps).item,undefined);
});
test('draft isolation, expiry, logout and unrelated keys',()=>{
 globalThis.sessionStorage={getItem(k){return this[k]},setItem(k,v){this[k]=v},removeItem(k){delete this[k]},other:1};
 const a={role:'agent',id:'1'}, input={id:'x',items:[{}]};
 saveDraft(a,input);assert.deepEqual(loadDraft(a),input);
 assert.equal(loadDraft({...a,id:'2'}),undefined);assert.equal(loadDraft({...a,impersonatedByAdmin:true}),undefined);
 sessionStorage['rukn:draft:2:agent:1']=JSON.stringify({at:0,form:input});assert.equal(loadDraft(a),undefined);
 saveDraft(a,input);clearDrafts();assert.equal(loadDraft(a),undefined);assert.equal(sessionStorage.other,1);delete globalThis.sessionStorage;
});