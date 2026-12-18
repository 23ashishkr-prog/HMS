import {test} from 'node:test';import assert from 'node:assert/strict'
import {freshDb,tenant} from './helpers'
import {registerPatient} from '../lib/services/patients'
import {scheduleStudy} from '../lib/services/radiology'
import {saveRoom,roomSlots} from '../lib/services/radiologyRooms'
test('radiology rooms: slots by hours, booked slots shown, double booking blocked',async()=>{const db=await freshDb();const {admin,mk}=await tenant(db,'Rad Rooms');const doc=await mk('doctor','Dr R'),tech=await mk('lab','Tech R')
 await assert.rejects(saveRoom(db,tech,{name:'CT 1',modality:'ct'}),(e:any)=>e.status===403)
 await assert.rejects(saveRoom(db,admin,{name:'CT 1',modality:'ct',opens:'10:00',closes:'09:00'}),(e:any)=>e.status===400)
 const room=await saveRoom(db,admin,{name:'CT 1',modality:'ct',opens:'09:00',closes:'10:00',slotMinutes:20,days:[1,2,3,4,5,6,7]})
 await assert.rejects(saveRoom(db,admin,{name:'ct 1',modality:'ct'}),(e:any)=>e.status===409)
 // A date safely in the future so no slot is "past".
 const date=new Date(Date.now()+3*86400e3).toISOString().slice(0,10)
 let s=await roomSlots(db,tech,{date,modality:'ct'});assert.equal(s.rooms.length,1);assert.deepEqual(s.rooms[0].slots.map((x:any)=>x.time),['09:00','09:20','09:40'])
 assert.equal((await roomSlots(db,tech,{date,modality:'mri'})).rooms.length,0)
 const order=async(name:string,mob:string)=>{const p=await registerPatient(db,admin,{fullName:name,mobile:mob});return (await db.query("insert into diagnostic_orders(hospital_id,patient_id,ordered_by,category,test_name) values($1,$2,$3,'radiology','CT Brain') returning id",[admin.hospitalId,p.id,doc.userId])).rows[0].id}
 const o1=await order('Pt One','9876500901'),o2=await order('Pt Two','9876500902')
 const at=s.rooms[0].slots[1].at
 await scheduleStudy(db,tech,o1,{modality:'ct',scheduledAt:at,room:'CT 1'})
 s=await roomSlots(db,tech,{date,roomId:room.id});assert.equal(s.rooms[0].slots[1].free,false);assert.equal(s.rooms[0].slots[1].patient,'Pt One');assert.equal(s.rooms[0].free,2)
 await assert.rejects(scheduleStudy(db,tech,o2,{modality:'ct',scheduledAt:new Date(Date.parse(at)+10*60e3).toISOString(),room:'ct 1'}),(e:any)=>e.status===409&&/already booked/.test(e.message))
 await scheduleStudy(db,tech,o2,{modality:'ct',scheduledAt:s.rooms[0].slots[2].at,room:'CT 1'})
 await scheduleStudy(db,tech,o1,{modality:'ct',scheduledAt:at,room:'CT 1',bodyPart:'Brain'}) // re-saving its own slot is fine
 await scheduleStudy(db,tech,o2,{modality:'ct',scheduledAt:at,room:'Portable'}) // rooms not set up are not checked
 const closed=await saveRoom(db,admin,{id:room.id,name:'CT 1',modality:'ct',opens:'09:00',closes:'10:00',slotMinutes:20,days:[((new Date(date+'T00:00:00Z').getUTCDay()+1)%7)||7]}) // only the next weekday
 assert.ok(closed.days.length===1);const c=await roomSlots(db,tech,{date,modality:'ct'});assert.equal(c.rooms[0].closed,true)
 const other=await tenant(db,'Other Rad');assert.equal((await roomSlots(db,other.admin,{date})).rooms.length,0)
})
