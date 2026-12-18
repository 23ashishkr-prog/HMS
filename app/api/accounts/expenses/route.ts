import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {addExpense,listExpenses} from '@/lib/services/accounts'
export const GET=api(async(c,db,r)=>listExpenses(db,c,{from:qs(r,'from'),to:qs(r,'to'),category:qs(r,'category')}),{module:'accounts',path:'/accounts'})
export const POST=api(async(c,db,r)=>({expense:await addExpense(db,c,await body(r))}),{module:'accounts',path:'/accounts',idempotent:true})
