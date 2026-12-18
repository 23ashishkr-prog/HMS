import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {HttpError} from '@/lib/services/core'
import {listLaundry,sendLaundry,receiveLaundry,dietBoard,setDiet,listTasks,addTask,updateTask,cssdBoard,saveSet,sterilize,moveCycle} from '@/lib/services/support'
/** GET ?section=laundry|diet|housekeeping|cssd. POST {section,action,...}. */
export const GET=api(async(c,db,r)=>{const s=qs(r,'section')
 if(s==='laundry')return listLaundry(db,c,{open:qs(r,'open')==='1'});if(s==='diet')return dietBoard(db,c);if(s==='housekeeping')return listTasks(db,c,{all:qs(r,'all')==='1'});if(s==='cssd')return cssdBoard(db,c)
 throw new HttpError(400,'Unknown section.')},{module:'support',path:'/support'})
export const POST=api(async(c,db,r)=>{const b:any=await body(r);const k=`${b.section}:${b.action}`
 switch(k){
  case 'laundry:send':return sendLaundry(db,c,b);case 'laundry:receive':return receiveLaundry(db,c,String(b.id||''),b)
  case 'diet:set':return setDiet(db,c,b)
  case 'housekeeping:add':return addTask(db,c,b);case 'housekeeping:update':return updateTask(db,c,String(b.id||''),b)
  case 'cssd:saveSet':return saveSet(db,c,b);case 'cssd:sterilize':return sterilize(db,c,b);case 'cssd:issue':case 'cssd:return':return moveCycle(db,c,String(b.id||''),b)}
 throw new HttpError(400,'Unknown action.')},{module:'support',path:'/support',idempotent:true})
