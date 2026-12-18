import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {checkIn} from '../lib/services/opd'
import {addBed,admit} from '../lib/services/ipd'
import {createInvoice,recordPayment} from '../lib/services/billing'
import {overview} from '../lib/services/reports'
import {today} from '../lib/services/core'
test('reports: counts patients, OPD, IPD occupancy and money for the period',async()=>{const db=await freshDb();const {admin,mk}=await tenant(db,'Rep Hosp');const rec=await mk('reception','R P'),doc=await mk('doctor','Dr P'),bill=await mk('billing','B P')
 const p=await registerPatient(db,rec,{fullName:'Rep Pt',mobile:'9876500881'});await checkIn(db,rec,{patientId:p.id,doctorId:doc.userId})
 await db.query("insert into encounters(hospital_id,patient_id,doctor_user_id,encounter_type) values($1,$2,$3,'OPD')",[admin.hospitalId,p.id,doc.userId])
 const bed=await addBed(db,admin,{ward:'G',bedNo:'1',dailyRate:0});await addBed(db,admin,{ward:'G',bedNo:'2',dailyRate:0});await admit(db,rec,{patientId:p.id,doctorId:doc.userId,bedId:bed.id,reason:'x'})
 const inv=await createInvoice(db,bill,{patientId:p.id,items:[{description:'Consult',unitPrice:400}]});await recordPayment(db,bill,inv.id||inv.invoice?.id,{amount:400,mode:'cash'})
 await assert.rejects(overview(db,rec),(e:any)=>e.status===403)
 const t=today();const o=await overview(db,bill,{from:t,to:t})
 assert.equal(o.patients.new,1);assert.ok(o.patients.opdVisits>=1);assert.equal(o.byDoctor[0].doctor,'Dr P');assert.equal(o.ipd.admissions,1);assert.equal(o.ipd.beds,2)
 assert.ok(o.ipd.occupancy!>=0&&o.ipd.occupancy!<=50);assert.equal(o.money.billed,400);assert.equal(o.money.collected,400);assert.equal(o.trend.length,1);assert.equal(o.trend[0].collected,400)
 const other=await tenant(db,'Other Rep');const z=await overview(db,other.admin,{from:t,to:t});assert.equal(z.patients.new,0);assert.equal(z.money.billed,0)
})
