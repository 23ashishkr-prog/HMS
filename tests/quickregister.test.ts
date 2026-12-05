import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {registerLookup,quickRegister,selfServiceSettings} from '../lib/services/selfservice'
import {listQueue,startEncounter} from '../lib/services/opd'
import {istToUtc} from '../lib/services/schedule'
import {today} from '../lib/services/core'
async function setup(){const db=await freshDb();const t=await tenant(db,'Quick Reg');const rec=await t.mk('reception','Desk Q'),doc=await t.mk('doctor','Dr Quick'),nurse=await t.mk('nurse','Nurse Q')
 const h=(await db.query('select code,checkin_key from hospitals where id=$1',[t.h.hospitalId])).rows[0];return {db,...t,rec,doc,nurse,code:h.code,key:h.checkin_key}}
const base={reason:'Fever since 2 days',doctorId:'any'}

test('QR register: off by default and needs the right key',async()=>{const s=await setup()
 await assert.rejects(registerLookup(s.db,s.code,s.key,{mobile:'9876511111'}),(e:any)=>e.status===404)
 await selfServiceSettings(s.db,s.admin,{selfCheckin:true})
 await assert.rejects(quickRegister(s.db,s.code,'wrong',{...base,mobile:'9876511111',name:'A B',gender:'Male',age:30}),(e:any)=>e.status===404)
 await assert.rejects(registerLookup(s.db,s.code,s.key,{mobile:'12345'}),(e:any)=>e.status===400)})

test('QR register: new patient gets a token, the reason reaches the queue and the nurse, allergies are saved',async()=>{const s=await setup();await selfServiceSettings(s.db,s.admin,{selfCheckin:true})
 assert.deepEqual((await registerLookup(s.db,s.code,s.key,{mobile:'9876511111'})).patients,[])
 await assert.rejects(quickRegister(s.db,s.code,s.key,{mobile:'9876511111',name:'Asha Verma',gender:'Female',age:34,doctorId:'any'}),(e:any)=>e.status===400&&/why/i.test(e.message))
 await assert.rejects(quickRegister(s.db,s.code,s.key,{...base,mobile:'9876511111',name:'Asha Verma',age:34}),(e:any)=>e.status===400&&/gender/i.test(e.message))
 const r:any=await quickRegister(s.db,s.code,s.key,{...base,mobile:'9876511111',name:'Asha Verma',gender:'Female',age:34,allergies:'Penicillin'})
 assert.equal(r.token,1);assert.equal(r.newPatient,true);assert.equal(r.doctor,'Dr Quick');assert.equal(r.firstName,'Asha');assert.equal(r.ahead,0)
 const p=(await s.db.query("select full_name,mobile,gender,date_of_birth,allergies,provisional from patients where mobile='+919876511111'")).rows[0]
 assert.equal(p.full_name,'Asha Verma');assert.equal(p.gender,'Female');assert.equal(p.allergies,'Penicillin');assert.equal(p.provisional,true)
 assert.equal(new Date().getFullYear()-new Date(p.date_of_birth).getFullYear(),34)
 const q=(await listQueue(s.db,s.rec)).find((x:any)=>x.token_no===1);assert.equal(q.visit_reason,'Fever since 2 days');assert.equal(q.self_registered,true);assert.equal(q.full_name,'Asha Verma')
 const e:any=await startEncounter(s.db,s.nurse,{queueId:q.id});assert.equal(e.chief_complaint,'Fever since 2 days')
 assert.equal((await s.db.query("select count(*)::int n from audit_log where action='self_register'")).rows[0].n,1)
 // Scanning again the same day returns the same token instead of a second one.
 const again:any=await quickRegister(s.db,s.code,s.key,{...base,mobile:'9876511111',name:'Asha Verma',gender:'Female',age:34});assert.equal(again.already,true);assert.equal(again.token,1)
 assert.equal((await s.db.query("select count(*)::int n from patients where mobile='+919876511111'")).rows[0].n,1)})

test('QR register: returning patient is found by mobile (masked), keeps their record and adds new allergies',async()=>{const s=await setup();await selfServiceSettings(s.db,s.admin,{selfCheckin:true})
 const p=await registerPatient(s.db,s.rec,{fullName:'Ravi Kumar Sharma',mobile:'9876522222',gender:'Male',dateOfBirth:'1980-02-02',allergies:'Sulfa'})
 const l=await registerLookup(s.db,s.code,s.key,{mobile:'+91 98765 22222'});assert.equal(l.patients.length,1)
 assert.deepEqual(Object.keys(l.patients[0]).sort(),['age','allergiesOnFile','gender','id','name']);assert.equal(l.patients[0].name,'Ravi S.');assert.equal(l.patients[0].allergiesOnFile,true)
 const r:any=await quickRegister(s.db,s.code,s.key,{...base,mobile:'9876522222',patientId:p.id,name:'Someone Else',allergies:'Peanuts'})
 assert.equal(r.newPatient,false);assert.equal(r.uhid,p.uhid)
 const row=(await s.db.query('select full_name,allergies from patients where id=$1',[p.id])).rows[0];assert.equal(row.full_name,'Ravi Kumar Sharma');assert.equal(row.allergies,'Sulfa; Peanuts')
 // A patient id that does not belong to this mobile is refused.
 const other=await registerPatient(s.db,s.rec,{fullName:'Other Person',mobile:'9876533333'})
 await assert.rejects(quickRegister(s.db,s.code,s.key,{...base,mobile:'9876522222',patientId:other.id}),(e:any)=>e.status===404)
 // A "new" registration with the same mobile and first name reuses the record instead of making a duplicate.
 const d:any=await quickRegister(s.db,s.code,s.key,{...base,mobile:'9876533333',name:'Other Person',gender:'Male',age:40});assert.equal(d.newPatient,false);assert.equal(d.uhid,other.uhid)})

test('QR register: any available doctor picks the shortest queue; today\'s appointment wins; unavailable doctor is refused',async()=>{const s=await setup();await selfServiceSettings(s.db,s.admin,{selfCheckin:true});const doc2=await s.mk('doctor','Dr Second')
 const a:any=await quickRegister(s.db,s.code,s.key,{...base,mobile:'9876544441',name:'One Patient',gender:'Male',age:20,doctorId:s.doc.userId});assert.equal(a.doctor,'Dr Quick')
 const b:any=await quickRegister(s.db,s.code,s.key,{...base,mobile:'9876544442',name:'Two Patient',gender:'Male',age:21});assert.equal(b.doctor,'Dr Second')
 await s.db.query('update users set online=false where id=$1',[doc2.userId])
 await assert.rejects(quickRegister(s.db,s.code,s.key,{...base,mobile:'9876544443',name:'Three Patient',gender:'Male',age:22,doctorId:doc2.userId}),(e:any)=>e.status>=400&&e.status<500)
 const p=await registerPatient(s.db,s.rec,{fullName:'Appt Person',mobile:'9876544444'})
 await s.db.query('insert into appointments(hospital_id,patient_id,doctor_user_id,scheduled_at) values($1,$2,$3,$4)',[s.h.hospitalId,p.id,s.doc.userId,istToUtc(today(),23*60)])
 const c:any=await quickRegister(s.db,s.code,s.key,{...base,mobile:'9876544444',patientId:p.id,doctorId:doc2.userId});assert.equal(c.appointment,true);assert.equal(c.doctor,'Dr Quick')})

test('QR register: too many wrong record ids from one mobile are blocked',async()=>{const s=await setup();await selfServiceSettings(s.db,s.admin,{selfCheckin:true})
 for(let i=0;i<5;i++)await quickRegister(s.db,s.code,s.key,{...base,mobile:'9876555555',patientId:'00000000-0000-0000-0000-00000000000'+i}).catch(()=>{})
 await assert.rejects(registerLookup(s.db,s.code,s.key,{mobile:'9876555555'}),(e:any)=>e.status===429)})

test('QR register: when no doctor is in, a new patient is not saved',async()=>{const s=await setup();await selfServiceSettings(s.db,s.admin,{selfCheckin:true});await s.db.query("update users set online=false where role='doctor'")
 await assert.rejects(quickRegister(s.db,s.code,s.key,{...base,mobile:'9876566666',name:'No Doc',gender:'Male',age:50}),(e:any)=>e.status===409)
 assert.equal((await s.db.query("select count(*)::int n from patients where mobile='+919876566666'")).rows[0].n,0)})
