import {api,body} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {cancelExpense} from '@/lib/services/accounts'
/** Cancel (never delete) an expense, with a reason. */
export const DELETE=api(async(c,db,r,p)=>cancelExpense(db,c,p.id,await body(r)),{module:'accounts',path:'/accounts'})
