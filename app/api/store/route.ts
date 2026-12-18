import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {listItems,saveItem} from '@/lib/services/store'
export const GET=api(async(c,db,r)=>listItems(db,c,{all:qs(r,'all')==='1'}),{module:'store',path:'/store'})
export const POST=api(async(c,db,r)=>({item:await saveItem(db,c,await body(r))}),{module:'store',path:'/store',idempotent:true})
