import {api,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {overview} from '@/lib/services/reports'
export const GET=api(async(c,db,r)=>overview(db,c,{from:qs(r,'from'),to:qs(r,'to')}),{module:'reports',path:'/reports'})
