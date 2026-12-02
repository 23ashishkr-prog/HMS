import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic';import {otcSale,listOtcSales} from '@/lib/services/otc';import {tx} from '@/lib/services/auth';import {getDb} from '@/lib/db'
/** Over-the-counter sales to walk-in customers. POST runs in one transaction so stock and the bill move together. */
export const GET=api(async(c,db,r)=>({sales:await listOtcSales(db,c,qs(r,'date'))}),{module:'pharmacy',path:'/pharmacy'})
export const POST=api(async(c,db,r)=>{const b=await body(r);return {sale:await tx(getDb(),t=>otcSale(t,c,b))}},{module:'pharmacy',idempotent:true,path:'/pharmacy'})
