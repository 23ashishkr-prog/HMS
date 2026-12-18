import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {addReferral,listReferrals} from '@/lib/services/referrals'
export const GET=api(async(c,db,r)=>listReferrals(db,c,{from:qs(r,'from'),to:qs(r,'to'),direction:qs(r,'direction'),referrerId:qs(r,'referrerId'),patientId:qs(r,'patientId')}),{module:'referrals',path:'/referrals'})
export const POST=api(async(c,db,r)=>({referral:await addReferral(db,c,await body(r))}),{module:'referrals',path:'/referrals',idempotent:true})
