import {api,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {ledger,profitLoss,revenue} from '@/lib/services/accounts';import {HttpError} from '@/lib/services/core'
/** GET ?view=ledger|pl|revenue&from=YYYY-MM-DD&to=YYYY-MM-DD */
export const GET=api(async(c,db,r)=>{const v=qs(r,'view')||'revenue',q={from:qs(r,'from'),to:qs(r,'to')}
 if(v==='ledger')return ledger(db,c,q);if(v==='pl')return profitLoss(db,c,q);if(v==='revenue')return revenue(db,c,q);throw new HttpError(400,'Unknown view.')},{module:'accounts',path:'/accounts'})
