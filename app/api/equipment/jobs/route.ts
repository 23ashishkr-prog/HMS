import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {listJobs,openJob} from '@/lib/services/equipment'
export const GET=api(async(c,db,r)=>listJobs(db,c,{equipmentId:qs(r,'equipmentId'),open:qs(r,'open')==='1'}),{module:'equipment',path:'/equipment'})
export const POST=api(async(c,db,r)=>({job:await openJob(db,c,await body(r))}),{module:'equipment',path:'/equipment',idempotent:true})
