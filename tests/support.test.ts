import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {addBed,admit,discharge} from '../lib/services/ipd'
import {sendLaundry,receiveLaundry,listLaundry,dietBoard,setDiet,addTask,updateTask,listTasks,saveSet,sterilize,moveCycle,cssdBoard} from '../lib/services/support'
test('support: laundry shortfall, diet board, housekeeping after discharge, CSSD',async()=>{process.env.LINK_SECRET='test-link-secret'
 const db=await freshDb();const {admin,mk}=await tenant(db,'Sup Hosp');const rec=await mk('reception','R S'),doc=await mk('doctor','Dr S'),nurse=await mk('nurse','N S'),lab=await mk('lab','L S')
 // Laundry
 await assert.rejects(sendLaundry(db,doc,{department:'Ward A',items:[{item:'Bedsheet',qty:2}]}),(e:any)=>e.status===403)
 await assert.rejects(sendLaundry(db,nurse,{department:'Ward A',items:[]}),(e:any)=>e.status===400)
 const lb=await sendLaundry(db,nurse,{department:'Ward A',items:[{item:'Bedsheet',qty:10},{item:'Towel',qty:4}]})
 await assert.rejects(receiveLaundry(db,nurse,lb.id,{items:[{item:'Gown',qty:1}]}),(e:any)=>e.status===400)
 assert.equal((await receiveLaundry(db,rec,lb.id,{items:[{item:'Bedsheet',qty:9},{item:'Towel',qty:4}]})).status,'partial')
 assert.equal((await receiveLaundry(db,rec,lb.id,{items:[{item:'Bedsheet',qty:10},{item:'Towel',qty:4}]})).status,'returned')
 assert.equal((await listLaundry(db,nurse,{open:true})).batches.length,0)
 // Diet
 const bed=await addBed(db,admin,{ward:'General',bedNo:'G1',dailyRate:0});const p=await registerPatient(db,rec,{fullName:'Diet Pt',mobile:'9876500771'})
 const a=await admit(db,rec,{patientId:p.id,doctorId:doc.userId,bedId:bed.id,reason:'Fever'})
 await assert.rejects(setDiet(db,rec,{admissionId:a.id,diet:'Soft',meals:['lunch']}),(e:any)=>e.status===403)
 await assert.rejects(setDiet(db,nurse,{admissionId:a.id,diet:'Soft',meals:[]}),(e:any)=>e.status===400)
 await setDiet(db,nurse,{admissionId:a.id,diet:'Diabetic',meals:['breakfast','lunch','dinner']});await setDiet(db,doc,{admissionId:a.id,diet:'Soft',meals:['lunch','dinner']})
 let d=await dietBoard(db,rec);assert.equal(d.patients[0].diet,'Soft');assert.equal(d.kitchen.lunch.Soft,1);assert.equal(d.kitchen.breakfast,undefined)
 // Discharge creates a bed-cleaning task and stops the diet
 await discharge(db,admin,a.id,{summary:'Better',diagnosis:'Fever',overrideReason:'test'})
 const t=(await listTasks(db,rec)).tasks;assert.equal(t.length,1);assert.equal(t[0].kind,'discharge');assert.equal(t[0].priority,'urgent')
 assert.equal((await db.query('select count(*)::int n from diet_orders where active')).rows[0].n,0)
 await updateTask(db,rec,t[0].id,{status:'done'});assert.equal((await listTasks(db,rec)).tasks[0].status,'done')
 await assert.rejects(addTask(db,rec,{kind:'spill'}),(e:any)=>e.status===400)
 assert.equal((await addTask(db,rec,{area:'OPD',kind:'spill'})).priority,'urgent')
 // CSSD
 await assert.rejects(saveSet(db,rec,{code:'x',name:'y'}),(e:any)=>e.status===403)
 const set=await saveSet(db,nurse,{code:'lap-01',name:'Laparotomy set',shelfLifeDays:7});assert.equal(set.code,'LAP-01')
 await assert.rejects(saveSet(db,nurse,{code:'LAP-01',name:'dup'}),(e:any)=>e.status===409)
 await assert.rejects(sterilize(db,nurse,{setId:set.id,method:'steam'}),(e:any)=>e.status===400)
 const bad=await sterilize(db,nurse,{setId:set.id,method:'steam',indicatorPassed:false});assert.equal(bad.status,'failed')
 await assert.rejects(moveCycle(db,nurse,bad.id,{action:'issue',issuedTo:'OT'}),(e:any)=>e.status===409)
 const ok=await sterilize(db,nurse,{setId:set.id,method:'steam',indicatorPassed:true})
 assert.equal((await cssdBoard(db,doc)).sets[0].ready,1)
 await moveCycle(db,nurse,ok.id,{action:'issue',issuedTo:'OT 1'});await moveCycle(db,nurse,ok.id,{action:'return'})
 await db.query("update cssd_cycles set status='sterile',expires_on='2020-01-01' where id=$1",[ok.id])
 await assert.rejects(moveCycle(db,nurse,ok.id,{action:'issue',issuedTo:'OT'}),(e:any)=>e.status===409&&/expired/.test(e.message))
 await assert.rejects(cssdBoard(db,lab),(e:any)=>e.status===403)
 const o=await tenant(db,'Other Sup');assert.equal((await listTasks(db,o.admin)).tasks.length,0);await assert.rejects(receiveLaundry(db,o.admin,lb.id,{items:[]}),(e:any)=>e.status===404)
})
