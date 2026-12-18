import {api,body} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {updateJob} from '@/lib/services/equipment'
export const PATCH=api(async(c,db,r,p)=>({job:await updateJob(db,c,p.id,await body(r))}),{module:'equipment',path:'/equipment'})
