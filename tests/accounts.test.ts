import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {createInvoice,recordPayment} from '../lib/services/billing'
import {addExpense,cancelExpense,listExpenses,ledger,profitLoss,revenue,period} from '../lib/services/accounts'
import {requireModule} from '../lib/services/tenancy'
import {today} from '../lib/services/core'

test('accounts: expenses, day book, P&L and revenue from real bills',async()=>{const db=await freshDb();const {admin,mk}=await tenant(db,'Acct Hosp');const rec=await mk('reception','R A'),bill=await mk('billing','B A')
 const p=await registerPatient(db,rec,{fullName:'Acct Pt',mobile:'9876500551'})
 const inv=await createInvoice(db,bill,{patientId:p.id,items:[{description:'Consult',unitPrice:500},{description:'X-ray',unitPrice:700}]});const iid=inv.id||inv.invoice?.id
 await recordPayment(db,bill,iid,{amount:1000,mode:'upi'})
 await assert.rejects(addExpense(db,rec,{category:'Rent',description:'x',amount:10,mode:'cash'}),(e:any)=>e.status===403)
 await assert.rejects(addExpense(db,bill,{category:'Rent',description:'Dec rent',amount:0,mode:'cash'}),(e:any)=>e.status===400)
 await assert.rejects(addExpense(db,bill,{category:'Rent',description:'Dec rent',amount:100,mode:'barter'}),(e:any)=>e.status===400)
 await assert.rejects(addExpense(db,bill,{category:'Rent',description:'Dec rent',amount:100,gstAmount:200,mode:'cash'}),(e:any)=>e.status===400)
 const e1=await addExpense(db,bill,{category:'Rent',description:'Dec rent',amount:300,mode:'netbanking'})
 const e2=await addExpense(db,bill,{category:'Salaries',description:'Nurse',amount:100,mode:'cash'})
 assert.match(e1.expense_no,/^EXP-\d{4}-0001$/)
 let l=await listExpenses(db,bill);assert.equal(l.total,400)
 await assert.rejects(cancelExpense(db,bill,e2.id,{reason:'dup'}),(e:any)=>e.status===403)
 await cancelExpense(db,admin,e2.id,{reason:'Duplicate'});l=await listExpenses(db,bill);assert.equal(l.total,300);assert.equal(l.expenses.length,2)
 await assert.rejects(cancelExpense(db,admin,e2.id,{reason:'again'}),(e:any)=>e.status===404)
 const d=await ledger(db,bill);assert.equal(d.totalIn,1000);assert.equal(d.totalOut,300);assert.equal(d.net,700);assert.equal(d.byMode.upi.in,1000)
 const pl=await profitLoss(db,bill);assert.equal(pl.totalIncome,1200);assert.equal(pl.totalExpenses,300);assert.equal(pl.net,900)
 const r=await revenue(db,bill);assert.equal(r.billed,1200);assert.equal(r.collected,1000);assert.equal(r.outstanding,200);assert.equal(r.ageing['0-30 days'],200);assert.equal(r.bills,1)
 assert.equal(r.daily.find((x:any)=>x.day===today()).collected,1000)
 assert.throws(()=>period({from:'2026-02-01',to:'2026-01-01'}),(e:any)=>e.status===400)
 // Tenant isolation: another hospital sees none of it.
 const other=await tenant(db,'Other Acct');assert.equal((await revenue(db,other.admin)).billed,0);assert.equal((await listExpenses(db,other.admin)).expenses.length,0)
})
test('accounts and the other operations modules are Hospital-plan only',async()=>{const db=await freshDb();const c=await tenant(db,'Clinic Ops','clinic');const h=await tenant(db,'Hosp Ops','engage')
 for(const m of ['accounts','referrals','equipment','support','store','reports'] as const){await assert.rejects(requireModule(db,c.admin,m),(e:any)=>e.status===402);await requireModule(db,h.admin,m)}})
