import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {createInvoice} from '../lib/services/billing'
import {addReferral,listReferrals,listReferrers,referralSummary,saveReferrer,updateReferral} from '../lib/services/referrals'
test('referrals: referrers, in and out, business per referrer, isolation',async()=>{const db=await freshDb();const {admin,mk}=await tenant(db,'Ref Hosp');const rec=await mk('reception','R R'),doc=await mk('doctor','Dr R'),bill=await mk('billing','B R'),nurse=await mk('nurse','N R')
 const p=await registerPatient(db,rec,{fullName:'Ref Pt',mobile:'9876500661'})
 await assert.rejects(saveReferrer(db,doc,{name:'Dr X'}),(e:any)=>e.status===403)
 await assert.rejects(saveReferrer(db,rec,{name:'Dr X',phone:'123'}),(e:any)=>e.status===400)
 const r1=await saveReferrer(db,rec,{name:'Dr Mehta',kind:'doctor',organisation:'Mehta Clinic',phone:'+91 98765 00001'});assert.equal(r1.phone,'9876500001')
 await assert.rejects(addReferral(db,rec,{direction:'in',patientId:p.id}),(e:any)=>e.status===400)
 await assert.rejects(addReferral(db,nurse,{direction:'in',patientId:p.id,referrerId:r1.id}),(e:any)=>e.status===403)
 const x=await addReferral(db,rec,{direction:'in',patientId:p.id,referrerId:r1.id,reason:'Chest pain'})
 await assert.rejects(addReferral(db,doc,{direction:'out',patientId:p.id}),(e:any)=>e.status===400)
 await addReferral(db,doc,{direction:'out',patientId:p.id,toName:'Dr Rao',toSpecialty:'Cardiology'})
 await createInvoice(db,bill,{patientId:p.id,items:[{description:'Consult',unitPrice:800}]})
 const s=await referralSummary(db,bill);assert.equal(s.byReferrer[0].name,'Dr Mehta');assert.equal(s.byReferrer[0].billed,800);assert.equal(s.totals.in,1);assert.equal(s.outgoing[0].specialty,'Cardiology')
 await assert.rejects(updateReferral(db,rec,x.id,{status:'weird'}),(e:any)=>e.status===400)
 assert.equal((await updateReferral(db,rec,x.id,{status:'seen'})).status,'seen')
 assert.equal((await listReferrals(db,rec,{direction:'in'})).referrals.length,1)
 assert.equal((await listReferrers(db,rec)).referrers[0].referrals,1)
 const o=await tenant(db,'Other Ref');assert.equal((await listReferrals(db,o.admin)).referrals.length,0)
 await assert.rejects(addReferral(db,o.admin,{direction:'in',patientId:p.id,referrerId:r1.id}),(e:any)=>e.status===404)
})
