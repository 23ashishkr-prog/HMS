import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {NAV,navFor,inPlan,openFromSettings} from '../lib/nav'
import {PLAN_MODULES} from '../lib/plans'
import {requireModule,createStaff,updateStaff} from '../lib/services/tenancy'
import {setupStatus} from '../lib/services/setup'
import {accessMatrix,accessFor,setAccess,createCustomRole,deleteCustomRole,assignCustomRole,requirePath} from '../lib/services/roleaccess'
import {myRoster,addStaffLeave,deleteStaffLeave,saveShifts} from '../lib/services/roster'
// Plan-based access (Clinic sees Home, front office, Doctor, Bills, Settings), self-service leave, and custom roles.

const names=(xs:{name:string}[])=>xs.map(x=>x.name).sort()
test('Clinic plan: the menu is Home, front office, Doctor, Bills, My leave and Settings for the admin and staff',()=>{const clinic=[...PLAN_MODULES.clinic]
 assert.deepEqual(names(navFor('admin',clinic).open),names(NAV.filter(n=>['/dashboard','/frontdesk','/patients','/appointments','/followups','/opd','/billing','/me/leave','/admin/settings'].includes(n.path))))
 for(const n of navFor('admin',clinic).open)assert.ok(['front','clinical','billing','manage',undefined].includes(n.group),n.name)
 assert.ok(!navFor('doctor',clinic).open.some(n=>['/emergency','/schedules','/clearance','/laboratory','/pharmacy'].includes(n.path)))
 assert.ok(navFor('reception',clinic).open.some(n=>n.path==='/me/leave'))
 // Staff roster leaves the menu but the admin still opens it from Settings (doctor timetables)
 assert.ok(openFromSettings('/schedules',clinic));assert.ok(!inPlan('/emergency',clinic))
 // the hospital plans keep every page they had
 const basic=[...PLAN_MODULES.basic];for(const p of ['/emergency','/clearance','/schedules','/admin/flow','/abdm','/laboratory'])assert.ok(inPlan(p,basic),p)})

test('Clinic plan: hospital-only APIs answer 402 and Roles & access lists only plan pages',async()=>{const db=await freshDb();const T=await tenant(db,'PA Clinic','clinic')
 await requireModule(db,T.admin,'billing');for(const m of ['emergency','agents','abdm','reports'] as const)await assert.rejects(requireModule(db,T.admin,m),/Available on/)
 const m=await accessMatrix(db,T.admin);assert.ok(!m.items.some((i:any)=>i.path==='/emergency'));assert.ok(m.items.some((i:any)=>i.path==='/billing'))
 const B=await tenant(db,'PA Basic','basic');for(const x of ['emergency','agents','abdm','reports','roster','clearance'] as const)await requireModule(db,B.admin,x)})

test('any staff member applies for upcoming leave and cancels it before it starts; doctors edit their own week',async()=>{const db=await freshDb();const T=await tenant(db,'PA Leave','basic');const nurse=await T.mk('nurse','Nurse Asha'),doc=await T.mk('doctor','Dr Mehta')
 const day=(n:number)=>new Date(Date.now()+330*60000+n*86400e3).toISOString().slice(0,10)
 const l=await addStaffLeave(db,nurse,nurse.userId,{startDate:day(3),endDate:day(4),leaveType:'casual'})
 let me=await myRoster(db,nurse);assert.equal(me.leaves.length,1);assert.equal(me.leaves[0].from_date,day(3));assert.equal(me.online,null);assert.equal(me.canEditWeek,false)
 await assert.rejects(addStaffLeave(db,nurse,doc.userId,{startDate:day(5)}),/Only an admin/)
 await deleteStaffLeave(db,nurse,l.id);me=await myRoster(db,nurse);assert.equal(me.leaves.length,0)
 // leave already running: the nurse cannot cancel it herself
 const run=(await db.query("insert into doctor_time_off(hospital_id,doctor_user_id,start_at,end_at,reason,leave_type,created_by) values($1,$2,now()-interval '1 hour',now()+interval '1 day','x','sick',$2) returning id",[T.admin.hospitalId,nurse.userId])).rows[0]
 await assert.rejects(deleteStaffLeave(db,nurse,run.id),/already started/)
 await saveShifts(db,doc,doc.userId,[{day:1,start:'10:00',end:'13:00',slotMinutes:15}]);const dm=await myRoster(db,doc);assert.equal(dm.canEditWeek,true);assert.equal(dm.shifts.length,1);assert.equal(typeof dm.online,'boolean')
 await assert.rejects(saveShifts(db,nurse,nurse.userId,[{day:1,start:'09:00',end:'17:00'}]),/Only an admin/)})

test('custom roles: created on a base role, own menu on top, assigned only to people of that role',async()=>{const db=await freshDb();const T=await tenant(db,'PA Custom','basic');const rec=await T.mk('reception','Rec Neha'),nurse=await T.mk('nurse','Nurse Ravi')
 await setAccess(db,T.admin,{role:'reception',path:'/appointments',allowed:false})
 const m=await createCustomRole(db,T.admin,{name:'Senior receptionist',baseRole:'reception'});const key=m.created as string
 const row=(p:string)=>m.items.find((i:any)=>i.path===p)!.cells[key];assert.equal(row('/appointments').default,false,'starts from the base role as the admin changed it');assert.equal(row('/frontdesk').allowed,true)
 await assert.rejects(createCustomRole(db,T.admin,{name:'senior RECEPTIONIST',baseRole:'reception'}),/already exists/)
 await assert.rejects(createCustomRole(db,T.admin,{name:'Doctor',baseRole:'nurse'}),/built-in/)
 await assert.rejects(createCustomRole(db,rec,{name:'X role',baseRole:'nurse'}),/Only the hospital admin/)
 await setAccess(db,T.admin,{role:key,path:'/appointments',allowed:true});await setAccess(db,T.admin,{role:key,path:'/admin/flow',allowed:true}).then(()=>assert.fail('admin page given'),e=>assert.match(e.message,/not given/))
 await assert.rejects(requirePath(db,rec,'/appointments'),/turned off/)
 await assert.rejects(assignCustomRole(db,T.admin,nurse.userId,key),/built on Reception/)
 await assignCustomRole(db,T.admin,rec.userId,key);assert.equal((await accessFor(db,rec))['/appointments'],true);await requirePath(db,rec,'/appointments')
 await deleteCustomRole(db,T.admin,key);assert.equal((await accessFor(db,rec))['/appointments'],false,'back to the base role menu')
 assert.equal((await db.query('select custom_role_id from users where id=$1',[rec.userId])).rows[0].custom_role_id,null)})

test('Clinic plan adds only doctor and front-desk users; Roles & access and custom roles are locked',async()=>{const db=await freshDb();const T=await tenant(db,'PA People','clinic')
 const doc=await T.mk('doctor','Dr Clinic');await T.mk('reception','Desk Clinic')
 for(const role of ['nurse','lab','pharmacy','billing','admin'])await assert.rejects(createStaff(db,T.admin,{role,fullName:'X '+role,email:role+'@pap.in',password:'S3cure-pass!'}),(e:any)=>e.status===402&&/doctor and front-desk/.test(e.message))
 await assert.rejects(updateStaff(db,T.admin,doc.userId,{role:'nurse'}),(e:any)=>e.status===402)
 await assert.rejects(setAccess(db,T.admin,{role:'doctor',path:'/patients',allowed:false}),(e:any)=>e.status===402)
 await assert.rejects(createCustomRole(db,T.admin,{name:'Head nurse',baseRole:'nurse'}),(e:any)=>e.status===402)
 const st=await setupStatus(db,T.admin);const ids=st.steps.map((s:any)=>s.id);assert.ok(!ids.includes('beds')&&!ids.includes('pharmacy'));assert.match(st.steps.find((s:any)=>s.id==='users').detail,/of 2 staff roles/);assert.equal(st.steps.find((s:any)=>s.id==='users').done,true)})
