import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {listRooms,roomSlots,saveRoom} from '@/lib/services/radiologyRooms'
/** GET: rooms (?all=1 includes inactive), or slots when ?date= is given (&modality= / &roomId=). POST: add or edit a room (admin). */
export const GET=api(async(c,db,r)=>qs(r,'date')?await roomSlots(db,c,{date:qs(r,'date')||undefined,modality:qs(r,'modality')||undefined,roomId:qs(r,'roomId')||undefined}):{rooms:await listRooms(db,c,{all:qs(r,'all')==='1'})},{module:'lab'})
export const POST=api(async(c,db,r)=>({room:await saveRoom(db,c,await body(r))}),{module:'lab'})
