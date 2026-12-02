import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {checkIn,startEncounter} from '../lib/services/opd'
import {finishConsultation} from '../lib/services/flows'
import {addMedicine,receiveStock,dispense} from '../lib/services/pharmacy'
import {createInvoice,recordPayment,setDiscount,listInvoices,recordRefund} from '../lib/services/billing'
import {otcSale} from '../lib/services/otc'
import {tallyXml,gstSummaryCsv} from '../lib/services/gst'
// Regression tests for the bugs found by the second (re-test) hospital day.

async function rxFor(db:any,T:any,items:any[]){const rec=await T.mk('reception','Rec '+Math.random()),doc=await T.mk('doctor','Dr '+Math.random())
 const p=await registerPatient(db,rec,{fullName:'Rajesh Sharma',mobile:'98'+String(Math.floor(Math.random()*1e8)).padStart(8,'0'),gender:'Male',dateOfBirth:'1970-01-01'});const t=await checkIn(db,rec,{patientId:p.id,doctorId:doc.userId});const e=await startEncounter(db,doc,{queueId:t.id})
 await finishConsultation(db,doc,e.id,{diagnoses:[{description:'Type 2 diabetes'}],items});return (await db.query('select id from prescriptions where patient_id=$1',[p.id])).rows[0].id}

test('short-quantity dispense keeps the prescription open; a recorded substitute counts as given',async()=>{const db=await freshDb();const T=await tenant(db,'RT Pharmacy');const ph=await T.mk('pharmacy','Ph RT')
 const met=await addMedicine(db,ph,{name:'Metformin',strength:'500mg',form:'tablet',unitPrice:2}),pcm=await addMedicine(db,ph,{name:'Paracetamol',strength:'500mg',form:'tablet',unitPrice:1})
 for(const m of [met,pcm])await receiveStock(db,ph,{medicineId:m.id,batchNo:'B'+m.id.slice(0,4),expiryDate:'2030-01-01',quantity:200})
 const rx1=await rxFor(db,T,[{medicine:'Metformin 500mg',dose:'1 tab',frequency:'1-0-1',duration:'30 days',quantity:'60'}])
 const a=await dispense(db,ph,rx1,{lines:[{medicineId:met.id,quantity:40}]});assert.equal(a.status,'partially_dispensed');assert.deepEqual(a.owed,['Metformin 500mg'])
 const b=await dispense(db,ph,rx1,{lines:[{medicineId:met.id,quantity:20}]});assert.equal(b.status,'dispensed')
 const rx2=await rxFor(db,T,[{medicine:'Crocin 500mg',dose:'1 tab',frequency:'SOS',duration:'3 days'}])
 const c=await dispense(db,ph,rx2,{lines:[{medicineId:pcm.id,quantity:9,prescribed:'Crocin 500mg',substitute:true}]});assert.equal(c.status,'dispensed');assert.deepEqual(c.owed,[])})

test('discount updates the bill status; the invoice list shows paid net of refunds',async()=>{const db=await freshDb();const T=await tenant(db,'RT Bill');const bil=await T.mk('billing','Bill RT'),rec=await T.mk('reception','Rec RT2')
  const p=await registerPatient(db,rec,{fullName:'Kavita Joshi',mobile:'9822001122',gender:'Female',dateOfBirth:'1985-01-01'})
 const inv=await createInvoice(db,bil,{patientId:p.id,items:[{description:'Consultation',unitPrice:1000}]});await recordPayment(db,bil,inv.id,{amount:800,mode:'upi'})
 assert.equal((await db.query('select status from invoices where id=$1',[inv.id])).rows[0].status,'partially_paid')
 await setDiscount(db,bil,inv.id,{discount:200,reason:'Senior citizen'});assert.equal((await db.query('select status from invoices where id=$1',[inv.id])).rows[0].status,'paid','balance 0 after the discount')
 await recordRefund(db,bil,inv.id,{amount:100,mode:'upi',reason:'Overcharged'});const row:any=(await listInvoices(db,bil,'Kavita')).find((x:any)=>x.id===inv.id);assert.equal(row.paid,700)})

test('counter (OTC) sales appear in the GST CSV and in Tally with a receipt',async()=>{const db=await freshDb();const T=await tenant(db,'RT OTC');const ph=await T.mk('pharmacy','Ph OTC'),bil=await T.mk('billing','Bill OTC')
 await db.query("update hospitals set gstin='27ABCDE1234F1Z5' where id=$1",[T.admin.hospitalId])
 const m=await addMedicine(db,ph,{name:'ORS',form:'sachet',unitPrice:25,gstRate:5});await receiveStock(db,ph,{medicineId:m.id,batchNo:'O1',expiryDate:'2030-01-01',quantity:20})
 const s=await otcSale(db,ph,{customerName:'Ramesh Gupta',paymentMode:'cash',lines:[{medicineId:m.id,quantity:3}]});const day=new Date(Date.now()+330*60000).toISOString().slice(0,10)
 for(const by of ['invoice','line'] as const){const csv=await gstSummaryCsv(db,bil,day,day,by);assert.match(csv,/B2C,,,,,5,/);const xml=await tallyXml(db,bil,day,day,by);assert.ok(xml.includes(s.sale_no||s.saleNo||'/OTC/'),'sale voucher');assert.match(xml,/VCHTYPE="Receipt"/)}})
