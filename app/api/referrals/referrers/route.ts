import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {listReferrers,saveReferrer} from '@/lib/services/referrals'
export const GET=api(async(c,db,r)=>listReferrers(db,c,{all:qs(r,'all')==='1'}),{module:'referrals',path:'/referrals'})
export const POST=api(async(c,db,r)=>({referrer:await saveReferrer(db,c,await body(r))}),{module:'referrals',path:'/referrals',idempotent:true})
