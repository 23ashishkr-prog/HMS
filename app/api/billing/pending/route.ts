import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic';import {unbilledCharges,autoBill} from '@/lib/services/flows';import {tx} from '@/lib/services/auth';import {getDb} from '@/lib/db'
export const GET=api(async(c,db,r)=>({charges:await unbilledCharges(db,c,qs(r,'patientId'))}),{module:'billing',path:'/billing'})
/** In one transaction, so the per-patient lock in autoBill holds until the bill is written. */
export const POST=api(async(c,db,r)=>{const b=await body(r);return tx(getDb(),t=>autoBill(t,c,b.patientId))},{module:'billing',idempotent:true,path:'/billing'})
