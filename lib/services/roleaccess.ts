/** Admin-controlled role access: which staff role sees which menu item. A role_access row overrides the built-in
 *  default in lib/nav.ts (NAV[].roles). Admin always sees everything and Home stays on for everyone.
 *  Pages under /admin/ are backed by admin-only services, so they can be turned off for a role but not given to a new one. */
import {Ctx,Db,HttpError,audit,opt} from './core'
import {NAV,ALWAYS_ON,Role,canSee,inPlan} from '../nav'
import {getSubscription,requireModule} from './tenancy'
export const STAFF_ROLES=['doctor','nurse','reception','lab','pharmacy','billing'] as const
export type StaffRole=typeof STAFF_ROLES[number]
const isStaff=(r:unknown):r is StaffRole=>STAFF_ROLES.includes(r as StaffRole)
const item=(path:unknown)=>NAV.find(n=>n.path===path)
export const narrowOnly=(path:string)=>path.startsWith('/admin/')
const groupOf=(n:typeof NAV[number])=>n.inSettings||n.path==='/admin/settings'?'settings':n.more?'more':'daily'
const ROLE_LABEL:Record<string,string>={doctor:'Doctor',nurse:'Nurse',reception:'Reception',lab:'Lab',pharmacy:'Pharmacy',billing:'Billing',admin:'Admin'}
function adminOnly(ctx:Ctx){if(ctx.role!=='admin')throw new HttpError(403,'Only the hospital admin can change who sees what.')}
/** Roles & access and custom roles are part of the hospital plans (the "access" area). */
async function advanced(db:Db,ctx:Ctx){adminOnly(ctx);await requireModule(db,ctx,'access')}
async function overrides(db:Db,hospitalId:string,role?:string){const r=await db.query('select role,path,allowed from role_access where hospital_id=$1'+(role?' and role=$2':''),role?[hospitalId,role]:[hospitalId]);return r.rows as {role:string;path:string;allowed:boolean}[]}

const CUSTOM='custom:'
const isCustomKey=(r:unknown):r is string=>typeof r==='string'&&/^custom:[0-9a-f-]{36}$/.test(r)
async function customRoles(db:Db,hospitalId:string){return (await db.query('select c.id,c.name,c.base_role,(select count(*)::int from users u where u.custom_role_id=c.id and u.active) users from custom_roles c where c.hospital_id=$1 order by lower(c.name)',[hospitalId])).rows as {id:string;name:string;base_role:StaffRole;users:number}[]}
async function customRole(db:Db,hospitalId:string,key:string){const id=key.slice(CUSTOM.length);const c=(await db.query('select id,name,base_role from custom_roles where id=$1 and hospital_id=$2',[id,hospitalId])).rows[0];if(!c)throw new HttpError(404,'Custom role not found.');return c as {id:string;name:string;base_role:StaffRole}}

/** The signed-in user's overrides (path → allowed), for the menu and page checks. Empty for admin.
 *  A user given a custom role gets the base role's menu first, then the custom role's own changes on top. */
export async function accessFor(db:Db,ctx:Ctx):Promise<Record<string,boolean>>{if(!isStaff(ctx.role))return {};const o:Record<string,boolean>={};for(const x of await overrides(db,ctx.hospitalId,ctx.role))o[x.path]=x.allowed
 const c=(await db.query('select c.id from users u join custom_roles c on c.id=u.custom_role_id and c.base_role=u.role::text where u.id=$1 and u.hospital_id=$2',[ctx.userId,ctx.hospitalId])).rows[0]
 if(c)for(const x of await overrides(db,ctx.hospitalId,CUSTOM+c.id))o[x.path]=x.allowed
 return o}

/** API guard for an area's main routes: 403 when the admin turned that menu item off for this role. */
export async function requirePath(db:Db,ctx:Ctx,path:string){const n=item(path);if(!n||ctx.role==='admin'||path===ALWAYS_ON)return;if(canSee(ctx.role as Role,path,await accessFor(db,ctx)))return
 throw new HttpError(403,`The ${n.name} menu is turned off for the ${ROLE_LABEL[ctx.role]||ctx.role} role. Ask your hospital admin to turn it on in Settings → Roles & access.`,{noAccess:true,path})}

export async function accessMatrix(db:Db,ctx:Ctx){adminOnly(ctx);const ov=new Map((await overrides(db,ctx.hospitalId)).map(x=>[x.role+' '+x.path,x.allowed]));const customs=await customRoles(db,ctx.hospitalId)
 const mods:string[]|null=(await getSubscription(db,ctx.hospitalId))?.modules||null
 // Only pages in the hospital's plan: a page the plan does not include cannot be given to anyone.
 const items=NAV.filter(n=>inPlan(n.path,mods)).map(n=>{const fixed=n.path===ALWAYS_ON;const cells:Record<string,{default:boolean;allowed:boolean;overridden:boolean}>={}
  for(const r of STAFF_ROLES){const d=n.roles.includes(r);const o=fixed?undefined:ov.get(r+' '+n.path);cells[r]={default:d,allowed:o==null?d:o,overridden:o!=null&&o!==d}}
  // A custom role starts from its base role's current menu (built-in default plus the admin's changes to that role).
  for(const c of customs){const k=CUSTOM+c.id,d=cells[c.base_role].allowed;const o=fixed?undefined:ov.get(k+' '+n.path);cells[k]={default:d,allowed:o==null?d:o,overridden:o!=null&&o!==d}}
  return {path:n.path,name:n.name,icon:n.icon,group:groupOf(n),module:n.module||null,locked:fixed,narrowOnly:narrowOnly(n.path),defaultRoles:n.roles.filter(r=>r!=='admin'),cells}})
 const keys=[...STAFF_ROLES,...customs.map(c=>CUSTOM+c.id)]
 return {roles:[...STAFF_ROLES.map(r=>({role:r,label:ROLE_LABEL[r],custom:false,overrides:items.filter(i=>i.cells[r].overridden).length})),
   ...customs.map(c=>({role:CUSTOM+c.id,id:c.id,label:c.name,custom:true,base:c.base_role,baseLabel:ROLE_LABEL[c.base_role],users:c.users,overrides:items.filter(i=>i.cells[CUSTOM+c.id].overridden).length}))],
  baseRoles:STAFF_ROLES.map(r=>({role:r,label:ROLE_LABEL[r]})),items,overrides:items.reduce((s,i)=>s+keys.filter(r=>i.cells[r].overridden).length,0)}}

export async function setAccess(db:Db,ctx:Ctx,b:{role?:unknown;path?:unknown;allowed?:unknown}){await advanced(db,ctx)
 if(b.role==='admin')throw new HttpError(400,'Admin always sees every page, including Settings and Roles & access.')
 const cr=isCustomKey(b.role)?await customRole(db,ctx.hospitalId,b.role):null
 if(!cr&&!isStaff(b.role))throw new HttpError(400,'Choose a staff role.');const n=item(b.path);if(!n)throw new HttpError(400,'Unknown menu item.')
 if(typeof b.allowed!=='boolean')throw new HttpError(400,'allowed must be true or false.')
 if(n.path===ALWAYS_ON)throw new HttpError(400,'Home stays on for everyone.')
 const role=String(b.role),allowed=b.allowed,base=cr?cr.base_role:role as StaffRole,label=cr?cr.name:ROLE_LABEL[role]
 // The custom role's default is what its base role sees now; a built-in role's default is the menu in lib/nav.ts.
 const def=cr?canSee(base as Role,n.path,Object.fromEntries((await overrides(db,ctx.hospitalId,base)).map(x=>[x.path,x.allowed]))):n.roles.includes(base)
 if(allowed&&!n.roles.includes(base)&&narrowOnly(n.path))throw new HttpError(400,`${n.name} only works for ${n.roles.filter(r=>r!=='admin').map(r=>ROLE_LABEL[r]).join(', ')||'the admin'}. It can be turned off, but not given to ${label}.`,{narrowOnly:true})
 if(allowed===def)await db.query('delete from role_access where hospital_id=$1 and role=$2 and path=$3',[ctx.hospitalId,role,n.path])
 else await db.query('insert into role_access(hospital_id,role,path,allowed,updated_by) values($1,$2,$3,$4,$5) on conflict(hospital_id,role,path) do update set allowed=excluded.allowed,updated_by=excluded.updated_by,updated_at=now()',[ctx.hospitalId,role,n.path,allowed,ctx.userId])
 await audit(db,ctx,'role_access_set','role_access',null,{role,path:n.path,allowed,default:def})
 const warning=allowed&&!n.roles.includes(base)?`${label} now sees ${n.name}. Some actions on that page may still be limited to ${n.roles.filter(r=>r!=='admin').map(r=>ROLE_LABEL[r]).join(', ')||'the admin'}.`:null
 return {...await accessMatrix(db,ctx),warning}}

/** Back to the built-in defaults: one role, or every role when none is given. */
export async function resetAccess(db:Db,ctx:Ctx,b:{role?:unknown}={}){await advanced(db,ctx);if(b.role!=null&&b.role!==''&&!isStaff(b.role)&&!isCustomKey(b.role))throw new HttpError(400,'Choose a staff role.')
 const role=b.role?String(b.role):null
 const r=await db.query('delete from role_access where hospital_id=$1'+(role?' and role=$2':'')+' returning path',role?[ctx.hospitalId,role]:[ctx.hospitalId])
 await audit(db,ctx,'role_access_reset','role_access',null,{role:role||'all',removed:r.rows.length})
 return {...await accessMatrix(db,ctx),removed:r.rows.length}}

/** Create a custom role: a name of the admin's choosing on top of a staff role. Its menu starts as the base role's. */
export async function createCustomRole(db:Db,ctx:Ctx,b:{name?:unknown;baseRole?:unknown}){await advanced(db,ctx);const name=String(opt(b.name as any)||'').trim().replace(/\s+/g,' ')
 if(name.length<2||name.length>40)throw new HttpError(400,'Give the role a name of 2 to 40 characters.')
 if(!isStaff(b.baseRole))throw new HttpError(400,'Choose the staff role it is based on (what this person can do: Doctor, Nurse, Reception, Lab, Pharmacy or Billing).')
 if(Object.values(ROLE_LABEL).some(l=>l.toLowerCase()===name.toLowerCase()))throw new HttpError(409,`${name} is a built-in role. Pick another name.`)
 if((await db.query('select 1 from custom_roles where hospital_id=$1 and lower(name)=lower($2)',[ctx.hospitalId,name])).rows[0])throw new HttpError(409,`A role named ${name} already exists.`)
 if((await customRoles(db,ctx.hospitalId)).length>=30)throw new HttpError(400,'Up to 30 custom roles per hospital.')
 const r=(await db.query('insert into custom_roles(hospital_id,name,base_role,created_by) values($1,$2,$3,$4) returning id',[ctx.hospitalId,name,b.baseRole,ctx.userId])).rows[0]
 await audit(db,ctx,'custom_role_create','custom_role',r.id,{name,base:b.baseRole});return {...await accessMatrix(db,ctx),created:CUSTOM+r.id}}
/** Delete a custom role. People who had it go back to their base role's menu. */
export async function deleteCustomRole(db:Db,ctx:Ctx,key:unknown){await advanced(db,ctx);if(!isCustomKey(key))throw new HttpError(400,'Choose a custom role.');const c=await customRole(db,ctx.hospitalId,key)
 await db.query('delete from role_access where hospital_id=$1 and role=$2',[ctx.hospitalId,key]);await db.query('delete from custom_roles where id=$1 and hospital_id=$2',[c.id,ctx.hospitalId])
 await audit(db,ctx,'custom_role_delete','custom_role',c.id,{name:c.name});return accessMatrix(db,ctx)}
/** Give a staff member a custom role (or clear it with null). The custom role must be built on the person's own role. */
export async function assignCustomRole(db:Db,ctx:Ctx,userId:unknown,key:unknown){await advanced(db,ctx)
 const u=(await db.query('select id,role::text role,full_name from users where id=$1 and hospital_id=$2',[String(userId||''),ctx.hospitalId])).rows[0];if(!u)throw new HttpError(404,'User not found.')
 if(key==null||key===''){await db.query('update users set custom_role_id=null where id=$1',[u.id]);await audit(db,ctx,'custom_role_assign','user',u.id,{role:null});return {ok:true,customRole:null}}
 if(!isCustomKey(key))throw new HttpError(400,'Choose a custom role.');const c=await customRole(db,ctx.hospitalId,key)
 if(c.base_role!==u.role)throw new HttpError(400,`${c.name} is built on ${ROLE_LABEL[c.base_role]}, but ${u.full_name} is ${ROLE_LABEL[u.role]||u.role}. Change their role first, or pick a role built on ${ROLE_LABEL[u.role]||u.role}.`)
 await db.query('update users set custom_role_id=$2 where id=$1',[u.id,c.id]);await audit(db,ctx,'custom_role_assign','user',u.id,{role:c.name});return {ok:true,customRole:{id:c.id,name:c.name}}}
