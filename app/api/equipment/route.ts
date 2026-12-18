import {api,body,qs} from '@/lib/api';export const runtime='nodejs';export const dynamic='force-dynamic'
import {listEquipment,saveEquipment} from '@/lib/services/equipment'
export const GET=api(async(c,db,r)=>listEquipment(db,c,{status:qs(r,'status'),department:qs(r,'department')}),{module:'equipment',path:'/equipment'})
export const POST=api(async(c,db,r)=>({equipment:await saveEquipment(db,c,await body(r))}),{module:'equipment',path:'/equipment',idempotent:true})
