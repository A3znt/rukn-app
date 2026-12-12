import type { Actor, OrderInput, WarehouseProduct } from './api';
import { localPhone } from '../../shared/phone.mjs';

export function digits(text:string) {
  return text.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace(/[\u200e\u200f]/g,'');
}
const clean = (s:string)=>digits(s).toLowerCase().replace(/[أإآ]/g,'ا').replace(/[ـً-ٟ]/g,'').replace(/[^\p{L}\d]+/gu,' ').trim();
function single<T>(rows:T[],name:(row:T)=>string,text:string) {
  const hits=rows.filter(r=>clean(name(r)) && (' '+text+' ').includes(' '+clean(name(r))+' '));
  return hits.length===1 ? hits[0] : undefined;
}
export function extractOrder(message:string,locations:{city:string;areas:string[]}[],products:WarehouseProduct[]){
  const raw=digits(message).slice(0,3000);
  const text=clean(raw);
  const numbers=[...new Set([...raw.matchAll(/(?<!\d)(?:\+?218|0)[ ()-]*9[1-4](?:[ ()-]*\d){7}(?!\d)/g)].map(m=>localPhone(m[0].replace(/\D/g,''))))];
  const lines=raw.split(/\n/).map(l=>l.trim()).filter(Boolean);
  const labeled=lines.find(l=>/^(?:الاسم|الإسم|اسم الزبون|اسم)\s*[:：-]/.test(l));
  const candidate=(labeled||lines[0]||'').replace(/^(?:الاسم|الإسم|اسم الزبون|اسم)\s*[:：-]\s*/,'');
  const customer=/^[\p{L}]+(?: +[\p{L}]+){1,4}$/u.test(candidate) && !/السلام|نبي|اريد|طاولة|العنوان|مرحبا|التوصيل/.test(candidate) &&
    ![...locations.map(r=>r.city),...products.map(p=>p.name)].some(x=>clean(x)&&clean(candidate).includes(clean(x))) ? candidate : '';
  const address=lines.find(l=>/^(?:العنوان|عنوان|نقطة دالة|اقرب نقطة|أقرب نقطة)\s*[:：-]/.test(l))?.replace(/^[^:：-]+[:：-]\s*/,'')||'';
  const place=single(locations,l=>l.city,text);
  const area=place && single(place.areas.filter(a=>clean(a)!==clean(place.city)),a=>a,text);
  const product=single(products.filter(p=>p.isPublished&&!p.isBlocked&&p.variants.length===1&&p.salePrice>0),p=>p.name,text);
  const quantities=[...raw.matchAll(/(?:عدد|الكمية|كمية|×)\s*[:=]?\s*(\d+)(?![\d.])/g)];
  const qty=quantities.length===1?Number(quantities[0][1]):1;
  const item=product && quantities.length<=1 && qty>0 && qty<=10000 ? {
    product:product.name+' - '+product.variants[0].sku, warehouseProductId:product.id,
    warehouseVariantId:product.variants[0].id, unitPrice:product.salePrice, quantity:qty
  } : undefined;
  return {customer,phone:numbers[0]||'',additionalPhones:numbers.slice(1,5),city:place?.city||'',area:area||'',address,item};
}

const prefix='rukn:draft:2:';
const key=(a:Actor)=>prefix+a.role+':'+a.id+(a.impersonatedByAdmin?':preview':'');
export function loadDraft(actor:Actor):OrderInput|undefined{
  try{
    const saved=JSON.parse(sessionStorage.getItem(key(actor))||'null');
    if(saved && Date.now()-saved.at<12*3600000 && saved.form?.id && Array.isArray(saved.form.items) && saved.form.items.length) return saved.form;
    sessionStorage.removeItem(key(actor));
  }catch { /* private browsing */ }
}
export function saveDraft(actor:Actor,form?:OrderInput){
  try{
    if(form) sessionStorage.setItem(key(actor),JSON.stringify({at:Date.now(),form}));
    else sessionStorage.removeItem(key(actor));
    return true;
  }catch{return false;}
}
export function clearDrafts(){
  try{Object.keys(sessionStorage).filter(k=>k.startsWith(prefix)).forEach(k=>sessionStorage.removeItem(k));}catch { /* no storage */ }
}
