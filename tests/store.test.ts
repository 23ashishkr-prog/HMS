import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {listItems,saveItem,moveStock,listMoves} from '../lib/services/store'
import {listExpenses} from '../lib/services/accounts'
test('store: items, receive with cost, issue, no negative stock, adjust, usage, expense',async()=>{const db=await freshDb();const {admin,mk}=await tenant(db,'Store Hosp');const ph=await mk('pharmacy','P S'),nurse=await mk('nurse','N S'),rec=await mk('reception','R S')
 await assert.rejects(saveItem(db,nurse,{name:'Gloves'}),(e:any)=>e.status===403)
 const g=await saveItem(db,ph,{name:'Gloves (M)',unit:'box',reorderLevel:5,category:'consumable'})
 await assert.rejects(saveItem(db,ph,{name:'gloves (m)'}),(e:any)=>e.status===409)
 const sup=(await db.query("insert into suppliers(hospital_id,name) values($1,'MedSupply') returning id",[admin.hospitalId])).rows[0]
 await moveStock(db,ph,{itemId:g.id,kind:'receive',qty:20,unitCost:150,supplierId:sup.id,batchNo:'B1',expiryDate:'2027-01-10',bookExpense:true,mode:'upi'})
 await assert.rejects(moveStock(db,ph,{itemId:g.id,kind:'issue',qty:2}),(e:any)=>e.status===400)
 await assert.rejects(moveStock(db,ph,{itemId:g.id,kind:'issue',qty:25,department:'Ward A'}),(e:any)=>e.status===409)
 const m=await moveStock(db,ph,{itemId:g.id,kind:'issue',qty:16,department:'Ward A'});assert.equal(m.stock,4);assert.equal(Number(m.qty),-16)
 await assert.rejects(moveStock(db,ph,{itemId:g.id,kind:'adjust',qty:-1}),(e:any)=>e.status===400)
 await moveStock(db,ph,{itemId:g.id,kind:'adjust',qty:-1,note:'Damaged box'})
 const l=await listItems(db,nurse);const it=l.items[0];assert.equal(it.stock,3);assert.ok(it.low);assert.equal(it.avg_cost,150);assert.equal(it.value,450);assert.ok(it.expiringSoon)
 await assert.rejects(listItems(db,rec),(e:any)=>e.status===403)
 const u=await listMoves(db,nurse);assert.equal(u.consumption[0].department,'Ward A');assert.equal(u.consumption[0].qty,16);assert.equal(u.consumption[0].value,2400)
 const ex=await listExpenses(db,admin);assert.equal(ex.total,3000);assert.equal(ex.expenses[0].vendor,'MedSupply')
 const o=await tenant(db,'Other Store');await assert.rejects(moveStock(db,o.admin,{itemId:g.id,kind:'receive',qty:1}),(e:any)=>e.status===404);assert.equal((await listItems(db,o.admin)).items.length,0)
})
