import {api,body} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {updateReferral} from '@/lib/services/referrals'
export const PATCH=api(async(c,db,r,p)=>({referral:await updateReferral(db,c,p.id,await body(r))}),{module:'referrals',path:'/referrals'})
