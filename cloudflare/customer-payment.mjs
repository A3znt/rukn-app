import {carrierStage} from '../shared/shipment-stage.mjs';
const cents=n=>Math.round(Number(n)*100);
export const electronic='الدفع الإلكتروني';

export function transferAccount(value){
 if(!value)return null;
 const account={};
 for(const [key,max] of [['bank',44],['branch',40],['holder',55],['number',40],['iban',34]]){
  const s=String(value[key]||'').trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16));
  if(s.length>max||/[\r\n|]/.test(s))throw Error('راجع طول وصيغة بيانات حساب التحويل.');
  account[key]=s;
 }
 if(!Object.values(account).some(Boolean))return null;
 if(!account.bank||!account.branch||!account.holder||!/^\d[\d -]{4,39}$/.test(account.number)||
   (account.iban&&!/^[a-zA-Z]{2}[a-zA-Z0-9 ]{10,32}$/.test(account.iban)))throw Error('أكمل المصرف والفرع واسم المستفيد ورقم الحساب، وراجع الآيبان إن وجد.');
 return account;
}

export function collectionPlan(lines,fee,paid){
 const gross=lines.reduce((v,x)=>v+cents(x.amount)*x.quantity,0);
 const amount=cents(paid||0),delivery=cents(fee||0);
 if(!Number.isSafeInteger(amount)||amount<0||Math.abs(Number(paid||0)-amount/100)>0.000001||amount>gross+delivery)throw Error('راجع المبلغ المدفوع وإجمالي الطلب.');
 const due=gross+delivery-amount;
 // With a prepaid delivery component the store pays shipping. Only the balance goes to the driver.
 const sender=amount>gross || (amount>0&&due===0);
 let collect=sender?due:gross-amount;
 const products=[];
 for(const item of lines){
  const value=Math.min(collect,cents(item.amount)*item.quantity);
  collect-=value;
  const unit=Math.floor(value/item.quantity),extra=value%item.quantity;
  const push=(quantity,price)=>products.push({...item,quantity,amount:price/100,isChargeable:price>0});
  if(extra)push(extra,unit+1);
  push(item.quantity-extra,unit);
 }
 if(collect!==0)throw Error('قيمة التوصيل المتبقية تتجاوز قيمة المنتجات. راجع الدفعة.');
 return {products,paymentBy:sender?'sender':'receiver',allowCardPayment:true};
}

export function transferNotes(account,paid,total){
 const due=Math.max(0,cents(total)-cents(paid||0))/100;
 const fields=account?['المصرف '+account.bank,'الفرع '+account.branch,'المستفيد '+account.holder,'الحساب '+account.number,account.iban?'IBAN '+account.iban:''].filter(Boolean):[];
 return ['الدفع الإلكتروني متاح', 'مدفوع '+Number(paid||0)+' د.ل، المتبقي '+due+' د.ل',
 due?'يُسمح للزبون بالحوالة حتى لقيمة التوصيل. يرجى إرفاق الإيصال في المحادثة وانتظار تأكيد ركن لتصفير المتبقي.':'تم السداد شامل التوصيل. لا تحصّل من الزبون.',
 ...fields];
}

export function paymentLog(order,next,by,method){
 const delta=cents(next)-cents(order.paid||0);
 if(!delta)return {};
 return {paymentHistory:[...(order.paymentHistory||[]),{amount:delta/100,total:cents(next)/100,by,method:method||electronic,at:new Date().toISOString()}]};
}

export function paymentInput(order,input){
 if(!input.version||input.version!==order.updatedAt||order.deletedAt||order.carrierDeletedAt||order.status==='creating')throw Error('تغيّر الطلب أو غير متاح. حدّثه قبل تسجيل الدفعة.');
 const amount=Number(input.amount);
 if(!Number.isFinite(amount)||amount<=0||Math.abs(cents(amount)/100-amount)>0.000001)throw Error('أدخل مبلغًا موجبًا حتى منزلتين عشريتين.');
 const paid=(cents(order.paid||0)+(input.reverse?-1:1)*cents(amount))/100;
 if(paid<0||paid>10000000)throw Error('راجع قيمة الدفعة.');
 if(!input.reverse&&[order.status,carrierStage(order.darbStatus)].some(stage=>['cancelled','returned','returning','released'].includes(stage)))throw Error('لا يمكن تحصيل طلب ملغي أو مرتجع.');
 return paid;
}
