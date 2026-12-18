import type {Order} from '../web/src/api';
export function singleCodeInquiry(source:Order,target:Order):string;
export function redirectText(source:{city:string;shipmentReference?:string},target:{city:string;shipmentReference?:string}):string;
