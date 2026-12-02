import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic';import {writeHandover,listHandovers,ackHandover} from '@/lib/services/handover';import {HttpError} from '@/lib/services/core'
/** Nurse shift handover: GET ?ward= lists open + last 24 h; POST writes one; PATCH {id,note} acknowledges. */
export const GET=api(async(c,db,r)=>({handovers:await listHandovers(db,c,{ward:qs(r,'ward')})}),{module:'ipd',path:'/ipd'})
export const POST=api(async(c,db,r)=>({handover:await writeHandover(db,c,await body(r))}),{module:'ipd',idempotent:true,path:'/ipd'})
export const PATCH=api(async(c,db,r)=>{const b:any=await body(r);if(!b?.id)throw new HttpError(400,'Which handover?');return {handover:await ackHandover(db,c,String(b.id),b)}},{module:'ipd',path:'/ipd'})
