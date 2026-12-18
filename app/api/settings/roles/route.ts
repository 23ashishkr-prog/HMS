import {api,body,qs} from '@/lib/api';import {HttpError} from '@/lib/services/core';export const runtime='nodejs';export const dynamic='force-dynamic';import {accessMatrix,setAccess,resetAccess,createCustomRole,deleteCustomRole,assignCustomRole} from '@/lib/services/roleaccess'
export const GET=api(async(c,db)=>accessMatrix(db,c));export const PUT=api(async(c,db,r)=>setAccess(db,c,await body(r)))
/** Custom roles: create, delete, assign to a user. */
export const POST=api(async(c,db,r)=>{const b:any=await body(r);if(b.action==='create')return createCustomRole(db,c,b);if(b.action==='delete')return deleteCustomRole(db,c,b.role);if(b.action==='assign')return assignCustomRole(db,c,b.userId,b.role);throw new HttpError(400,'Unknown action.')})
export const DELETE=api(async(c,db,r)=>resetAccess(db,c,{role:qs(r,'role')}))
