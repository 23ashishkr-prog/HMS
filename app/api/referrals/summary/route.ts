import {api,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {referralSummary} from '@/lib/services/referrals'
export const GET=api(async(c,db,r)=>referralSummary(db,c,{from:qs(r,'from'),to:qs(r,'to')}),{module:'referrals',path:'/referrals'})
