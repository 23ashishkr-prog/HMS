import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {addBed,admit} from '../lib/services/ipd'
import {writeHandover,listHandovers,ackHandover,shiftAt} from '../lib/services/handover'
import {addMedicine,receiveStock} from '../lib/services/pharmacy'
import {otcSale,listOtcSales,otcPdf} from '../lib/services/otc'
import {stockAdvice} from '../lib/services/rxstock'
import {createInvoice,addItem} from '../lib/services/billing'
import {tallyXml,gstSummaryCsv} from '../lib/services/gst'
import {checkScheme} from '../lib/services/pmjay'
import {signDepartment} from '../lib/services/clearance'
import {registerVisit} from '../lib/services/emergency'
// Items deferred from the role-by-role test run: shift handover, OTC sales, out-of-stock substitutes, export dating, wording.

const ist=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10)

test('shift handover: per patient or ward, the next shift acknowledges, not the writer',async()=>{const db=await freshDb();const T=await tenant(db,'RD Handover');const n1=await T.mk('nurse','Sister One');const n2=await T.mk('nurse','Sister Two');const doc=await T.mk('doctor','Dr Hand');const rec=await T.mk('reception','Rec Hand');const bill=await T.mk('billing','Bill Hand')
 const bed=(await addBed(db,T.admin,{ward:'General Ward',bedNo:'G1',dailyRate:800})).bed??(await db.query("select * from beds where bed_no='G1'")).rows[0]
 const p=await registerPatient(db,rec,{fullName:'Harpreet Kaur',mobile:'9844455566',gender:'Female'});const a=await admit(db,rec,{patientId:p.id,doctorId:doc.userId,bedId:bed.id})
 const h=await writeHandover(db,n1,{admissionId:a.id,summary:'Stable. Afebrile since noon.',pending:'21:00 IV Pantoprazole not given yet',shift:'evening'});assert.equal(h.ward,'General Ward')
 await writeHandover(db,n1,{ward:'general ward',summary:'Ward quiet; one bed free.'})
 await assert.rejects(writeHandover(db,n1,{ward:'Nowhere',summary:'x'}),/Ward not found/);await assert.rejects(writeHandover(db,n1,{admissionId:a.id,summary:''}),/summary/i);await assert.rejects(writeHandover(db,bill,{ward:'General Ward',summary:'x'}),(e:any)=>e.status===403)
 let list=await listHandovers(db,n2,{ward:'General Ward'});assert.equal(list.length,2);assert.equal(list.find((x:any)=>x.id===h.id).patient_name,'Harpreet Kaur')
 await assert.rejects(ackHandover(db,n1,h.id),/next shift/);const k=await ackHandover(db,n2,h.id,{note:'Will give at 21:00'});assert.ok(k.ack_at);assert.equal(k.ack_by,n2.userId)
 await assert.rejects(ackHandover(db,n2,h.id),/Already/)
 list=await listHandovers(db,n2,{});assert.equal(list[0].ack_at,null,'open handovers stay on top')
 assert.equal(shiftAt(new Date('2026-12-01T03:00:00Z')),'morning');assert.equal(shiftAt(new Date('2026-12-01T10:00:00Z')),'evening');assert.equal(shiftAt(new Date('2026-12-01T18:00:00Z')),'night')})

test('OTC sale: FEFO batches, GST split equally, payment mode, bill number and PDF',async()=>{const db=await freshDb();const T=await tenant(db,'RD Counter');const ph=await T.mk('pharmacy','Pharma One');const nurse=await T.mk('nurse','Nurse OTC')
 await db.query("update hospitals set gstin='27ABCDE1234F1Z5' where id=$1",[T.admin.hospitalId])
 const m=await addMedicine(db,ph,{name:'Paracetamol',strength:'650mg',form:'tablet',unitPrice:2.5,reorderLevel:10,gstRate:12,genericName:'Paracetamol'})
 await receiveStock(db,ph,{medicineId:m.id,batchNo:'LATE',expiryDate:'2031-01-01',quantity:50});await receiveStock(db,ph,{medicineId:m.id,batchNo:'EARLY',expiryDate:'2029-06-01',quantity:5})
 await assert.rejects(otcSale(db,ph,{customerName:'Walk-in',paymentMode:'bitcoin',lines:[{medicineId:m.id,quantity:2}]}),/how the customer paid/)
 await assert.rejects(otcSale(db,nurse,{customerName:'Walk-in',paymentMode:'cash',lines:[{medicineId:m.id,quantity:2}]}),(e:any)=>e.status===403)
 await assert.rejects(otcSale(db,ph,{customerName:'Walk-in',paymentMode:'cash',lines:[{medicineId:m.id,quantity:100}]}),/Not enough/)
 await assert.rejects(otcSale(db,ph,{customerName:'Walk-in',paymentMode:'cash',lines:[{medicineId:m.id,quantity:1.5}]}),/whole number/)
 const s=await otcSale(db,ph,{customerName:'Ravi',customerMobile:'9876543210',paymentMode:'upi',reference:'UTR1',lines:[{medicineId:m.id,quantity:10}]})
 assert.match(s.sale_no,/\/OTC\/\d{4}\/000001$/);assert.equal(Number(s.total),25);assert.equal(Number(s.cgst),Number(s.sgst));assert.equal(Number(s.taxable)+Number(s.cgst)+Number(s.sgst),25)
 assert.deepEqual(s.items[0].batches.map((b:any)=>[b.batchNo,b.qty]),[['EARLY',5],['LATE',5]])
 const left=(await db.query("select batch_no,quantity from medicine_batches where medicine_id=$1 order by expiry_date",[m.id])).rows;assert.deepEqual(left.map((r:any)=>r.quantity),[0,45])
 assert.equal((await listOtcSales(db,ph,ist())).length,1);const pdf=await otcPdf(db,ph,s.id);assert.ok(pdf.length>800)})

test('out-of-stock medicine: suggest an in-stock substitute with the same generic and strength',()=>{
 const st=[{id:'1',name:'Cetirizine',strength:'10mg',form:'tablet',generic_name:null,in_stock:0},{id:'2',name:'Alerid',strength:'10mg',form:'tablet',generic_name:'Cetirizine',in_stock:30},{id:'3',name:'Okacet',strength:'5mg',form:'tablet',generic_name:'Cetirizine',in_stock:40},{id:'4',name:'Dolo',strength:'650mg',form:'tablet',generic_name:'Paracetamol',in_stock:100}]
 const a=stockAdvice('Cetirizine 10mg',st)!;assert.deepEqual(a.substitutes.map(s=>s.id),['2'],'same strength only');assert.match(a.message,/out of stock.*Alerid 10mg/)
 assert.equal(stockAdvice('Dolo 650mg',st),null,'in stock: no advice');assert.match(stockAdvice('Paracetamol 650mg',st)!.message,/not stocked under that name.*Dolo 650mg/)
 assert.match(stockAdvice('Montelukast 10mg',st)!.message,/not stocked/)
 const none=stockAdvice('Cetirizine 10mg',st.filter(s=>s.id!=='2'))!;assert.deepEqual(none.substitutes,[]);assert.match(none.message,/no in-stock substitute/)})

test('accounts export: a running bill can be dated by the day each line was added',async()=>{const db=await freshDb();const T=await tenant(db,'RD Export');const bill=await T.mk('billing','Bill Exp');const rec=await T.mk('reception','Rec Exp')
 const p=await registerPatient(db,rec,{fullName:'Manoj Gupta',mobile:'9855566677',gender:'Male'});const inv=await createInvoice(db,bill,{patientId:p.id})
 await addItem(db,bill,inv.id,{description:'Bed day 1',unitPrice:1000});const l2=await addItem(db,bill,inv.id,{description:'Bed day 2',unitPrice:1000})
 const today=ist(),tomorrow=new Date(Date.parse(today+'T12:00:00Z')+86400e3).toISOString().slice(0,10)
 await db.query("update invoice_items set created_at=$2 where id=$1",[l2.id,tomorrow+'T06:00:00Z'])
 const byInv=await tallyXml(db,bill,today,tomorrow);assert.equal((byInv.match(/VCHTYPE="Sales"/g)||[]).length,1)
 const byLine=await tallyXml(db,bill,today,tomorrow,'line');assert.equal((byLine.match(/VCHTYPE="Sales"/g)||[]).length,2)
 assert.ok(byLine.includes(`<VOUCHERNUMBER>${inv.invoice_no}</VOUCHERNUMBER>`));assert.ok(byLine.includes(`<VOUCHERNUMBER>${inv.invoice_no}/${tomorrow.replace(/-/g,'').slice(2)}</VOUCHERNUMBER>`))
 assert.ok(byLine.includes(`<DATE>${tomorrow.replace(/-/g,'')}</DATE>`));const amounts=[...byLine.matchAll(/Sales - Exempt<\/LEDGERNAME><ISDEEMEDPOSITIVE>No<\/ISDEEMEDPOSITIVE><AMOUNT>([\d.]+)/g)].map(m=>m[1]);assert.deepEqual(amounts,['1000.00','1000.00'])
 const csv=await gstSummaryCsv(db,bill,today,tomorrow,'line');assert.ok(csv.startsWith('Section,'))})

test('wording: scheme card message, billing clearance, ER triage by reception',async()=>{assert.throws(()=>checkScheme('PMJAY',''),/PM-JAY ID \(or ABHA\) is required/);assert.throws(()=>checkScheme('XYZ','1'),/Unknown scheme/);assert.doesNotThrow(()=>checkScheme('CGHS','C-1'))
 const db=await freshDb();const T=await tenant(db,'RD Words');const doc=await T.mk('doctor','Dr Words');const rec=await T.mk('reception','Rec Words')
 const p=await registerPatient(db,rec,{fullName:'Lakshmi Iyer',mobile:'9866677788',gender:'Female'})
 await assert.rejects(signDepartment(db,doc,p.id,'billing'),/Billing clears through Finalize/);await assert.rejects(signDepartment(db,doc,p.id,'canteen'),/Unknown department\. Use one of/)
 const v:any=await registerVisit(db,rec,{patientId:p.id,arrivedAt:new Date().toISOString(),chiefComplaint:'Fall',triageLevel:'red'});assert.match(v.note,/nurse or doctor must triage/)
 const p2=await registerPatient(db,rec,{fullName:'Suresh Nair',mobile:'9877788899',gender:'Male'});const v2:any=await registerVisit(db,rec,{patientId:p2.id,arrivedAt:new Date().toISOString(),chiefComplaint:'Cough'});assert.equal(v2.note,undefined)})
