import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {listMoves,moveStock} from '@/lib/services/store'
export const GET=api(async(c,db,r)=>listMoves(db,c,{itemId:qs(r,'itemId'),from:qs(r,'from'),to:qs(r,'to')}),{module:'store',path:'/store'})
export const POST=api(async(c,db,r)=>({move:await moveStock(db,c,await body(r))}),{module:'store',path:'/store',idempotent:true})
