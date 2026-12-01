import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {updateSettings,createStaff} from '../lib/services/tenancy'
import {registerPatient,updatePatient,searchPatients} from '../lib/services/patients'
import {startEncounter,prescribe,checkIn} from '../lib/services/opd'
import {finishConsultation} from '../lib/services/flows'
import {addBed,admit} from '../lib/services/ipd'
import {addMedOrder,recordDose,addChart,patternTimes} from '../lib/services/nursing'
import {saveWeek} from '../lib/services/doctorsched'
import {addMedicine,receiveStock} from '../lib/services/pharmacy'
// Regression tests for the bugs found by the role-by-role test run (admin, reception, doctor, nurse, pharmacy).

test('settings PATCH changes only the keys sent and validates before writing',async()=>{const db=await freshDb();const T=await tenant(db,'RF Settings')
 await updateSettings(db,T.admin,{address:'12 MG Road',gstin:'27abcde1234f1z5',contactEmail:'front@x.in',contactPhone:'+91 22 4000 1234',legalName:'RF Pvt Ltd',city:'Mumbai',pincode:'400069'})
 await updateSettings(db,T.admin,{followupFreeDays:5})
 await assert.rejects(updateSettings(db,T.admin,{pincode:'40006'}),/PIN/);await assert.rejects(updateSettings(db,T.admin,{contactEmail:'nope'}),/email/i)
 const h=(await db.query('select address,gstin,contact_email,contact_phone,legal_name,city,pincode,followup_free_days from hospitals where id=$1',[T.h.hospitalId])).rows[0]
 assert.deepEqual(h,{address:'12 MG Road',gstin:'27ABCDE1234F1Z5',contact_email:'front@x.in',contact_phone:'+91 22 4000 1234',legal_name:'RF Pvt Ltd',city:'Mumbai',pincode:'400069',followup_free_days:5})
 await updateSettings(db,T.admin,{gstin:''});assert.equal((await db.query('select gstin from hospitals where id=$1',[T.h.hospitalId])).rows[0].gstin,null,'an empty value still clears a field')
 await assert.rejects(createStaff(db,T.admin,{role:'nurse',email:'not an email',fullName:'Bad',password:'Abcdefgh123!'}),/Email looks invalid/)})

test('patients: title does not dodge the duplicate check, PATCH keeps other fields, search tolerates spaces and word order',async()=>{const db=await freshDb();const T=await tenant(db,'RF Patients');const rec=await T.mk('reception','Rec RF')
 const p=await registerPatient(db,rec,{fullName:'Ramesh Kumar Yadav',mobile:'9840098400',gender:'Male',dateOfBirth:'1978-04-12'})
 await assert.rejects(registerPatient(db,rec,{fullName:'Mr. Ramesh Yadav',mobile:'9840098400',gender:'Male'}),/Possible duplicate/)
 const u=await updatePatient(db,rec,p.id,{city:'Pune'});assert.equal(u.mobile,p.mobile);assert.equal(String(u.date_of_birth instanceof Date?u.date_of_birth.toISOString():u.date_of_birth).slice(0,10),'1978-04-12');assert.equal(u.city,'Pune')
 assert.equal((await searchPatients(db,rec,'98400 98400')).length,1);assert.equal((await searchPatients(db,rec,'Yadav Ramesh')).length,1);assert.equal((await searchPatients(db,rec,'%')).length,0)})

test('doctor schedule: bad clock time is a 400 and keeps the saved week',async()=>{const db=await freshDb();const T=await tenant(db,'RF Sched');const doc=await T.mk('doctor','Dr RF')
 await saveWeek(db,T.admin,doc.userId,[{day:1,start:'09:00',end:'17:00'},{day:2,start:'09:00',end:'17:00'}] as any)
 await assert.rejects(saveWeek(db,T.admin,doc.userId,[{day:1,start:'09:00',end:'17:00'},{day:2,start:'23:00',end:'24:30'}] as any),/Invalid time/)
 assert.equal((await db.query('select count(*)::int n from doctor_availability where doctor_user_id=$1',[doc.userId])).rows[0].n,2)})

test('stock: impossible expiry and fractional quantity get clear 400s; beds reject unknown types and case duplicates',async()=>{const db=await freshDb();const T=await tenant(db,'RF Stock');const m=await addMedicine(db,T.admin,{name:'ORS',form:'sachet',unitPrice:20})
 await assert.rejects(receiveStock(db,T.admin,{medicineId:m.id,batchNo:'X',expiryDate:'2027-02-30',quantity:10}),/valid expiry/);await assert.rejects(receiveStock(db,T.admin,{medicineId:m.id,batchNo:'X',expiryDate:'2027-02-28',quantity:2.5}),/whole number/)
 await addBed(db,T.admin,{ward:'Male Ward',bedNo:'M1',dailyRate:1500});await assert.rejects(addBed(db,T.admin,{ward:'male ward',bedNo:'m1'}),/already exists/);await assert.rejects(addBed(db,T.admin,{ward:'W',bedNo:'X9',bedType:'luxury-suite'}),/Bed type/)
 assert.equal((await addBed(db,T.admin,{ward:'W',bedNo:'S1',bedType:'Semi private'})).bed_type,'semi-private')})

test('allergy conflict blocks the prescription until the doctor confirms; closed visits order nothing',async()=>{const db=await freshDb();const T=await tenant(db,'RF Allergy');const doc=await T.mk('doctor','Dr Allergy');const rec=await T.mk('reception','Rec A')
 const p=await registerPatient(db,rec,{fullName:'Gopal Iyer',mobile:'9445566778',gender:'Male',dateOfBirth:'1958-01-01',allergies:'Penicillin'});const t=await checkIn(db,rec,{patientId:p.id,doctorId:doc.userId});const e=await startEncounter(db,doc,{queueId:t.id})
 const err:any=await prescribe(db,doc,{encounterId:e.id,items:[{medicine:'Amoxicillin 500mg',frequency:'1-0-1',duration:'5 days'}]}).catch(x=>x);assert.equal(err.status,409);assert.ok(err.extra.rxBlocks.length)
 const ok=await prescribe(db,doc,{encounterId:e.id,items:[{medicine:'Amoxicillin 500mg',frequency:'1-0-1',duration:'5 days'}],ackWarnings:err.extra.rxBlocks.map((x:any)=>x.id)});assert.ok(ok)
 assert.equal((await db.query("select count(*)::int n from audit_log where action='rx_override'")).rows[0].n,1)
 const vit=(await db.query('select count(*)::int n from diagnoses where encounter_id=$1',[e.id]).catch(()=>({rows:[{n:0}]}))).rows[0].n
 await assert.rejects(finishConsultation(db,doc,e.id,{diagnoses:[{description:'URTI'}],items:[{medicine:'Amoxicillin 500mg'}]}),/Allergy/);assert.equal((await db.query('select count(*)::int n from diagnoses where encounter_id=$1',[e.id]).catch(()=>({rows:[{n:0}]}))).rows[0].n,vit,'nothing saved before the block')})

test('MAR: 1-0-1 gets dose times, no double charting, no doses outside the order or far in the future; BP must make sense',async()=>{const db=await freshDb();const T=await tenant(db,'RF MAR');const doc=await T.mk('doctor','Dr MAR'),nurse=await T.mk('nurse','Nurse MAR'),rec=await T.mk('reception','Rec MAR')
 assert.deepEqual(patternTimes('1-0-1'),['08:00','20:00']);assert.deepEqual(patternTimes('1-1-1-1'),['06:00','12:00','18:00','22:00']);assert.equal(patternTimes('weekly'),null)
 const p=await registerPatient(db,rec,{fullName:'Manoj Tiwari',mobile:'9811100011',gender:'Male',dateOfBirth:'1980-01-01'});const bed=await addBed(db,T.admin,{ward:'G',bedNo:'1',dailyRate:1000});const a=await admit(db,rec,{patientId:p.id,doctorId:doc.userId,bedId:bed.id,reason:'Dengue'})
 const o=await addMedOrder(db,doc,a.id,{medicine:'Paracetamol 500mg',frequency:'1-0-1',days:2});assert.deepEqual(o.times,['08:00','20:00']);await assert.rejects(addMedOrder(db,doc,a.id,{medicine:'X',frequency:'weekly'}),/Frequency not recognised/)
 const s=await addMedOrder(db,doc,a.id,{medicine:'Ondansetron 4mg',frequency:'SOS'});await recordDose(db,nurse,s.id,{status:'given'})
 await assert.rejects(recordDose(db,nurse,s.id,{status:'teleported'}),/status/);await assert.rejects(recordDose(db,nurse,o.id,{status:'given',at:'2027-06-01T14:30:00.000Z'}),/not due yet|outside/)
 const d=(await db.query('select id from ipd_med_doses where order_id=$1',[s.id])).rows;assert.equal(d.length,1)
 const day=new Date(Date.now()+330*60000).toISOString().slice(0,10);const slot=['20:00','08:00'].map(t=>new Date(Date.parse(day+'T'+t+':00+05:30'))).find(x=>x.getTime()<=Date.now()+3600e3)
 if(slot){await recordDose(db,nurse,o.id,{status:'given',at:slot.toISOString()});await assert.rejects(recordDose(db,nurse,o.id,{status:'held',at:slot.toISOString(),note:'x'}),/Already charted/);await recordDose(db,nurse,o.id,{status:'held',at:slot.toISOString(),note:'vomited',correct:true})}
 await assert.rejects(addChart(db,nurse,a.id,{kind:'vitals',bpSys:80,bpDia:120}),/diastolic/);await assert.rejects(addChart(db,nurse,a.id,{kind:'vitals',pulse:80,at:'2020-01-01T00:00:00Z'}),/before the admission/)})

test('billing: discount needs a reason and cannot go below paid; cancelling frees charges; a stay bills to its own invoice',async()=>{const db=await freshDb();const T=await tenant(db,'RF Bill');const doc=await T.mk('doctor','Dr Bill'),rec=await T.mk('reception','Rec Bill'),bil=await T.mk('billing','Bill RF')
 const {createInvoice,addItem,recordPayment,setDiscount,cancelInvoice}=await import('../lib/services/billing');const {autoBill,unbilledCharges}=await import('../lib/services/flows')
 const p=await registerPatient(db,rec,{fullName:'Manoj Tiwari',mobile:'9811100099',gender:'Male',dateOfBirth:'1980-01-01'})
 const opd=await createInvoice(db,bil,{patientId:p.id,items:[{description:'Dressing',unitPrice:1100}]});await recordPayment(db,bil,opd.id,{amount:500,mode:'cash'})
 await assert.rejects(setDiscount(db,bil,opd.id,{discount:100}),/reason/);await assert.rejects(setDiscount(db,bil,opd.id,{discount:700,reason:'x'}),/already paid/);await setDiscount(db,bil,opd.id,{discount:100,reason:'Senior citizen'})
 const bed=await addBed(db,T.admin,{ward:'General Ward',bedNo:'G3',dailyRate:1000});const a=await admit(db,rec,{patientId:p.id,doctorId:doc.userId,bedId:bed.id,reason:'Dengue'})
 const b1=await autoBill(db,bil,p.id,'bed');assert.notEqual(b1.invoiceId,opd.id,'the stay is not added to the old OPD bill');assert.equal((await db.query('select admission_id from invoices where id=$1',[b1.invoiceId])).rows[0].admission_id,a.id)
 assert.equal((await unbilledCharges(db,bil,p.id)).filter((x:any)=>x.sourceType==='bed').length,0);await cancelInvoice(db,bil,b1.invoiceId)
 assert.equal((await unbilledCharges(db,bil,p.id)).filter((x:any)=>x.sourceType==='bed').length,1,'cancelled bed day is billable again');const b2=await autoBill(db,bil,p.id,'bed');assert.ok(b2.items>=1)})
