import {api,body} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic';import {wardIndents,issueToWard} from '@/lib/services/pharmacy';import {tx} from '@/lib/services/auth';import {getDb} from '@/lib/db'
/** Inpatient (ward) medicine orders to issue, and issuing stock to one of them (FEFO, billed to the stay). */
export const GET=api(async(c,db)=>({indents:await wardIndents(db,c)}),{module:'pharmacy'})
export const POST=api(async(c,db,r)=>{const b=await body(r);return tx(getDb(),t=>issueToWard(t,c,b.orderId,b))},{module:'pharmacy',path:'/pharmacy',idempotent:true})
