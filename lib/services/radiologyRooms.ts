/** Radiology rooms / machines and their booking slots. Each room has one modality, opening hours, a slot length and the
 *  weekdays it works (ISO: 1 = Monday … 7 = Sunday). A slot is free when no live study is booked in that room in it.
 *  Times are India time (IST, +05:30). */
import {Ctx,Db,HttpError,audit,opt,required,requireRole,today} from './core'
import {MODALITY_IDS} from '../radiology'

const VIEW=['lab','doctor','nurse','admin'] as const
const DAY=/^\d{4}-\d{2}-\d{2}$/,HM=/^([01]\d|2[0-3]):[0-5]\d$/
const hm=(t:any)=>String(t).slice(0,5)
const istMs=(date:string,time:string)=>Date.parse(`${date}T${hm(time)}:00+05:30`)
const isoDow=(date:string)=>{const d=new Date(date+'T00:00:00Z').getUTCDay();return d===0?7:d}

export async function listRooms(db:Db,ctx:Ctx,q:{all?:boolean}={}){requireRole(ctx,[...VIEW])
 return (await db.query('select * from radiology_rooms where hospital_id=$1 and ($2 or active) order by active desc,modality,lower(name)',[ctx.hospitalId,!!q.all])).rows.map(r=>({...r,opens:hm(r.opens),closes:hm(r.closes)}))}

/** Create, or update when b.id is given. Admin only. */
export async function saveRoom(db:Db,ctx:Ctx,b:any){requireRole(ctx,['admin'])
 const name=required(b.name,'Room name').slice(0,60);const modality=String(b.modality||'');if(!MODALITY_IDS.includes(modality as any))throw new HttpError(400,'Choose the modality.')
 const opens=opt(b.opens)||'09:00',closes=opt(b.closes)||'17:00';if(!HM.test(opens)||!HM.test(closes))throw new HttpError(400,'Hours must be like 09:00.');if(closes<=opens)throw new HttpError(400,'Closing time must be after opening time.')
 const slot=Math.round(Number(b.slotMinutes??15));if(!(slot>=5&&slot<=240))throw new HttpError(400,'Slot length must be 5 to 240 minutes.')
 const days=([...new Set((Array.isArray(b.days)?b.days:[1,2,3,4,5,6]).map((d:any)=>Number(d)))] as number[]).filter(d=>d>=1&&d<=7).sort((x,y)=>x-y);if(!days.length)throw new HttpError(400,'Pick at least one working day.')
 const v=[name,modality,opens,closes,slot,days,b.active===undefined?true:!!b.active]
 if((await db.query('select 1 from radiology_rooms where hospital_id=$1 and lower(name)=lower($2) and id<>coalesce($3::uuid,gen_random_uuid())',[ctx.hospitalId,name,b.id||null])).rows[0])throw new HttpError(409,'There is already a room called '+name+'.')
 let r:any
 try{r=b.id?(await db.query('update radiology_rooms set name=$3,modality=$4,opens=$5,closes=$6,slot_minutes=$7,days=$8,active=$9 where id=$1 and hospital_id=$2 returning *',[b.id,ctx.hospitalId,...v])).rows[0]
  :(await db.query('insert into radiology_rooms(hospital_id,name,modality,opens,closes,slot_minutes,days,active) values($1,$2,$3,$4,$5,$6,$7,$8) returning *',[ctx.hospitalId,...v])).rows[0]}
 catch(e:any){if(e?.code==='23505')throw new HttpError(409,'There is already a room called '+name+'.');throw e}
 if(!r)throw new HttpError(404,'Room not found.')
 await audit(db,ctx,b.id?'radiology_room_update':'radiology_room_add','radiology_room',r.id,{name,modality});return {...r,opens:hm(r.opens),closes:hm(r.closes)}}

/** Studies holding a room in a time window: any booked study whose order is not cancelled. */
const BOOKED=`select s.order_id,s.scheduled_at,p.full_name,o.test_name from radiology_studies s join diagnostic_orders o on o.id=s.order_id join patients p on p.id=s.patient_id
 where s.hospital_id=$1 and lower(s.room)=lower($2) and s.scheduled_at is not null and o.status<>'cancelled' and s.scheduled_at>=$3 and s.scheduled_at<$4`

/** Free and booked slots for a date, for every active room of a modality (or one room). Past slots today are left out. */
export async function roomSlots(db:Db,ctx:Ctx,q:{date?:string;modality?:string;roomId?:string}){requireRole(ctx,[...VIEW])
 const date=q.date&&DAY.test(q.date)?q.date:today();const dow=isoDow(date),now=Date.now()
 const rooms=(await listRooms(db,ctx)).filter(r=>(!q.modality||r.modality===q.modality)&&(!q.roomId||r.id===q.roomId))
 const out=[]
 for(const r of rooms){if(!r.days.includes(dow)){out.push({room:r,closed:true,slots:[]});continue}
  const start=istMs(date,r.opens),end=istMs(date,r.closes),len=r.slot_minutes*60e3
  const booked=(await db.query(BOOKED,[ctx.hospitalId,r.name,new Date(start-len+1).toISOString(),new Date(end).toISOString()])).rows
  const slots=[];for(let t=start;t+len<=end;t+=len){if(t<now-5*60e3)continue
   const b=booked.find((x:any)=>{const s=new Date(x.scheduled_at).getTime();return s<t+len&&s+len>t})
   slots.push({at:new Date(t).toISOString(),time:new Date(t+330*60e3).toISOString().slice(11,16),free:!b,...(b?{orderId:b.order_id,patient:b.full_name,test:b.test_name}:{})})}
  out.push({room:r,closed:false,slots,free:slots.filter(s=>s.free).length})}
 return {date,rooms:out}}

/** Throws 409 when another live study is booked in the same configured room within one slot length of `at`.
 *  Free-text rooms that are not set up in Rooms are not checked. */
export async function assertRoomFree(db:Db,hid:string,room:string|null,at:string|null,orderId:string){if(!room||!at)return
 const r=(await db.query('select name,slot_minutes from radiology_rooms where hospital_id=$1 and lower(name)=lower($2)',[hid,room])).rows[0];if(!r)return
 const t=new Date(at).getTime(),len=r.slot_minutes*60e3
 const c=(await db.query(BOOKED+' and s.order_id<>$5 order by s.scheduled_at limit 1',[hid,room,new Date(t-len+1).toISOString(),new Date(t+len).toISOString(),orderId])).rows[0]
 if(c)throw new HttpError(409,`${r.name} is already booked at ${new Date(new Date(c.scheduled_at).getTime()+330*60e3).toISOString().slice(11,16)} for ${c.full_name} (${c.test_name}). Pick another slot.`)}
