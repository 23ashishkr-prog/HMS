import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {addCatalogItem,orderTest,advanceOrder} from '../lib/services/diagnostics'
import {checkValue,parseValues,DEFAULT_PARAMS,flagOf} from '../lib/services/labparams'
import {createInvoice,addItem,recordPayment,recordRefund,invoiceTotals} from '../lib/services/billing'
import {docNo} from '../lib/services/gst'
import {invoicePdf} from '../lib/services/invoicepdf'
import {addBed,admit,wardGender,updateBed} from '../lib/services/ipd'
import {changeOwnPassword} from '../lib/services/auth'
// Regression tests for the second role-by-role test run (lab, billing, reception, doctor, admin).

test('lab values: impossible numbers are rejected, typed text is parsed and flagged',()=>{const cbc=DEFAULT_PARAMS.CBC
 assert.throws(()=>checkValue(cbc[0],'abc'),/must be a number/);assert.throws(()=>checkValue(cbc[0],'250'),/not possible/)
 const v=parseValues(cbc,'Hb 6.2; TLC 11,200; Platelets 2.4');assert.deepEqual(v.map(x=>[x.k,x.value,x.flag]),[['hb',6.2,'critical_low'],['tlc',11200,'high'],['plt',2.4,'normal']])
 assert.equal(flagOf(cbc[0],13),'normal')})

test('lab: sample number on collect, critical flag, maker-checker verify, amend needs a reason',async()=>{const db=await freshDb();const T=await tenant(db,'RF2 Lab');const doc=await T.mk('doctor','Dr Lab2');const lab=await T.mk('lab','Lab Tech2');const rec=await T.mk('reception','Rec Lab2')
 const cbc=await addCatalogItem(db,T.admin,{code:'CBC',name:'Complete blood count',category:'lab',price:350})
 const p=await registerPatient(db,rec,{fullName:'Sunita Rao',mobile:'9811122233',gender:'Female'})
 const o=await orderTest(db,doc,{patientId:p.id,serviceId:cbc.id})
 await assert.rejects(advanceOrder(db,lab,o.id,{action:'result',resultText:'Hb 12'}),/Collect the sample/)
 await advanceOrder(db,lab,o.id,{action:'collect'});const c=(await db.query('select sample_no,collected_by from diagnostic_orders where id=$1',[o.id])).rows[0];assert.match(c.sample_no,/^L\d{6}\d{4}$/);assert.equal(c.collected_by,lab.userId)
 await advanceOrder(db,lab,o.id,{action:'result',resultText:'Hb 6.2; TLC 8000; Platelets 2.4'})
 const r=(await db.query('select critical,verified_at from diagnostic_orders where id=$1',[o.id])).rows[0];assert.equal(r.critical,true);assert.equal(r.verified_at,null,'a new result waits for verification')
 await assert.rejects(advanceOrder(db,lab,o.id,{action:'verify'}),/Another lab user/)
 await advanceOrder(db,T.admin,o.id,{action:'verify'});assert.ok((await db.query('select verified_at from diagnostic_orders where id=$1',[o.id])).rows[0].verified_at)
 await assert.rejects(advanceOrder(db,lab,o.id,{action:'amend',resultText:'Hb 7.2'}),/Reason/)})

test('billing: catalogue price override needs a reason, refunds reduce what was kept, PDF renders long bills',async()=>{const db=await freshDb();const T=await tenant(db,'RF2 Bill');const bill=await T.mk('billing','Bill Clerk2');const rec=await T.mk('reception','Rec Bill2')
 const opd=await addCatalogItem(db,T.admin,{code:'OPD',name:'General consultation',category:'consultation',price:500})
 const p=await registerPatient(db,rec,{fullName:'Arjun Mehta',mobile:'9822233344',gender:'Male'});const id=(await createInvoice(db,bill,{patientId:p.id})).id
 await assert.rejects(addItem(db,bill,id,{serviceId:opd.id,unitPrice:300}),/Write a reason/)
 await addItem(db,bill,id,{serviceId:opd.id,unitPrice:300,priceReason:'Staff family'});await addItem(db,bill,id,{description:'Dressing',unitPrice:700})
 await assert.rejects(addItem(db,bill,id,{description:'X',unitPrice:10,quantity:1.234}),/2 decimals/)
 await recordPayment(db,bill,id,{amount:1000,mode:'cash'});await recordRefund(db,bill,id,{amount:300,mode:'cash',reason:'Dressing not done'})
 const t=await invoiceTotals(db,id);assert.equal(t.received,1000);assert.equal(t.refunded,300);assert.equal(t.paid,700);assert.equal(t.balance,300)
 await assert.rejects(recordRefund(db,bill,id,{amount:5000,mode:'cash',reason:'too much'}))
 const items=Array.from({length:60},(_,i)=>({id:'i'+i,description:'Line '+i,quantity:1,unit_price:12345678.9}))
 const pdf=await invoicePdf({invoice:{invoice_no:'H/INV/2026/000001',hospital_name:'H',status:'open',created_at:new Date(),full_name:'A',uhid:'U1',discount_reason:'x'},items,payments:[],refunds:[{refunded_at:new Date(),mode:'cash',reason:'r',amount:1}],totals:{gross:1,discount:0,net:1,paid:0,received:0,refunded:1,balance:1},gst:{registered:false,lines:[]}})
 assert.ok(pdf.length>1000)})

test('e-invoice document number fits the IRP rule',()=>{for(const n of ['SUNRISE/INV/2026/000015','A/B/C','/X-1']){const d=docNo(n);assert.ok(d.length<=16&&/^[A-Za-z0-9][A-Za-z0-9/-]*$/.test(d),n+' → '+d)}assert.equal(docNo('SUNRISE/INV/2026/000015'),'SUNRI/26/000015')})

test('reception: a patient cannot be admitted to a ward for the other gender; occupied beds cannot be deactivated',async()=>{const db=await freshDb();const T=await tenant(db,'RF2 Ward');const doc=await T.mk('doctor','Dr Ward2');const rec=await T.mk('reception','Rec Ward2')
 assert.equal(wardGender('Female General Ward'),'female');assert.equal(wardGender('Male Ward'),'male');assert.equal(wardGender('ICU'),null)
 const f=(await addBed(db,T.admin,{ward:'Female Ward',bedNo:'F1',dailyRate:1000})).bed??(await db.query("select * from beds where bed_no='F1'")).rows[0];const m=(await addBed(db,T.admin,{ward:'Male Ward',bedNo:'M1',dailyRate:1000})).bed??(await db.query("select * from beds where bed_no='M1'")).rows[0]
 const p=await registerPatient(db,rec,{fullName:'Vikram Singh',mobile:'9833344455',gender:'Male'})
 await assert.rejects(admit(db,rec,{patientId:p.id,doctorId:doc.userId,bedId:f.id}),/female ward/)
 await admit(db,rec,{patientId:p.id,doctorId:doc.userId,bedId:m.id})
 await assert.rejects(updateBed(db,T.admin,{id:m.id,active:false}),/patient is in this bed/)
 const u=await updateBed(db,T.admin,{id:f.id,dailyRate:1200,active:false});assert.equal(Number(u.daily_rate),1200);assert.equal(u.active,false)
 await assert.rejects(updateBed(db,rec,{id:f.id,active:true}))})

test('admin: a recent password cannot be reused',async()=>{const db=await freshDb();const T=await tenant(db,'RF2 Pw')
 await changeOwnPassword(db,T.admin.userId,T.admin.hospitalId,'S3cure-pass!','Brand-new-pass-1')
 await assert.rejects(changeOwnPassword(db,T.admin.userId,T.admin.hospitalId,'Brand-new-pass-1','S3cure-pass!'),/used this password recently/)
 await changeOwnPassword(db,T.admin.userId,T.admin.hospitalId,'Brand-new-pass-1','Another-pass-22')})
