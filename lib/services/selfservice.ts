import {doctorStatuses,assertDoctorIn} from './doctorsched'
/** Patient self-service: QR self check-in at the hospital and WhatsApp booking. Both are off until an admin enables them. */
import {Ctx,Db,HttpError,audit,today} from './core'
import {checkIn} from './opd'
import {normalizeMobile,registerPatient,findDuplicates} from './patients'
import {freeSlots} from './patientcomms'
import {enqueue} from './notify'
import {istToUtc} from './schedule'
import crypto from 'node:crypto'
import {readIdImages,maskedId,docName,parseIdQr} from './idscan'
import {chat,llmConfigured} from '../ai/llm'
async function hosp(db:Db,code:string,key:string){const h=(await db.query('select id,name,code,self_checkin_enabled,checkin_key,country from hospitals where upper(code)=upper($1)',[String(code||'')])).rows[0];const a=Buffer.from(String(h?.checkin_key||'x')),b=Buffer.from(String(key||''));if(!h||!h.self_checkin_enabled||a.length!==b.length||!crypto.timingSafeEqual(a,b))throw new HttpError(404,'This check-in QR is not active. Please go to reception.');return h}
const systemCtx=async(db:Db,hid:string):Promise<Ctx>=>{const u=(await db.query("select id from users where hospital_id=$1 and role='admin' and active order by created_at limit 1",[hid])).rows[0];if(!u)throw new HttpError(503,'Self check-in unavailable. Please go to reception.');return {hospitalId:hid,userId:u.id,role:'reception'}}
export async function checkinInfo(db:Db,code:string,key:string){const h=await hosp(db,code,key);const d=(await doctorStatuses(db,h.id)).filter(x=>x.status!=='on_leave'&&x.online).map(x=>({id:x.id,full_name:x.full_name,available:x.status==='available'}));return {hospital:h.name,country:h.country||'IN',doctors:d}}
/** Patient identifies with mobile + date of birth (or UHID). Max 5 failed tries per mobile per 15 min. */
export async function selfCheckIn(db:Db,code:string,key:string,b:any){const h=await hosp(db,code,key);let mobile:string|null=null;try{mobile=normalizeMobile(b.mobile,h.country)}catch{};if(!mobile)throw new HttpError(400,'Enter your 10-digit mobile number.')
 const fails=(await db.query("select count(*)::int n from self_checkin_attempts where hospital_id=$1 and mobile=$2 and not ok and created_at>now()-interval '15 minutes'",[h.id,mobile])).rows[0].n;if(fails>=5)throw new HttpError(429,'Too many attempts. Please go to reception.')
 const dob=String(b.dob||'').trim(),uhid=String(b.uhid||'').trim().toUpperCase();if(!dob&&!uhid)throw new HttpError(400,'Enter your date of birth or UHID.')
 const p=(await db.query("select id,full_name,uhid from patients where hospital_id=$1 and mobile=$2 and (($3<>'' and date_of_birth=nullif($3,'')::date) or ($4<>'' and upper(uhid)=$4)) limit 1",[h.id,mobile,/^\d{4}-\d{2}-\d{2}$/.test(dob)?dob:'',uhid])).rows[0]
 await db.query('insert into self_checkin_attempts(hospital_id,mobile,ok) values($1,$2,$3)',[h.id,mobile,!!p]);if(!p)throw new HttpError(404,'We could not find your record with those details. Please go to reception — new patients register there.')
 const ctx=await systemCtx(db,h.id);const day=today()
 const q=(await db.query("select q.token_no,u.full_name doctor from doctor_queue q join users u on u.id=q.doctor_user_id where q.hospital_id=$1 and q.patient_id=$2 and q.visit_date=$3 and q.status<>'checked' order by q.checked_in_at desc limit 1",[h.id,p.id,day])).rows[0];if(q)return {already:true,token:q.token_no,doctor:q.doctor,firstName:p.full_name.split(' ')[0]}
 const ap=(await db.query("select id,doctor_user_id from appointments where hospital_id=$1 and patient_id=$2 and status in ('scheduled','confirmed') and scheduled_at>=$3 and scheduled_at<$4 order by scheduled_at limit 1",[h.id,p.id,istToUtc(day,0),istToUtc(day,1440)])).rows[0]
 const doctorId=ap?.doctor_user_id||b.doctorId;if(!doctorId)return {needDoctor:true,firstName:p.full_name.split(' ')[0]}
 if(!ap)await assertDoctorIn(db,h.id,doctorId,'Please choose another doctor or ask reception to book that time.')
 const r=await checkIn(db,ctx,{patientId:p.id,doctorId,appointmentId:ap?.id||null});await audit(db,ctx,'self_check_in','queue',r.id,{via:'qr',token:r.token_no,appointment:!!ap})
 const ahead=(await db.query("select count(*)::int n from doctor_queue where hospital_id=$1 and doctor_user_id=$2 and visit_date=$3 and status in ('waiting','called') and token_no<$4",[h.id,doctorId,day,r.token_no])).rows[0].n
 return {token:r.token_no,doctor:r.doctor,ahead,firstName:p.full_name.split(' ')[0],appointment:!!ap}}
export async function selfServiceSettings(db:Db,ctx:Ctx,b?:any){if(b){if(ctx.role!=='admin')throw new HttpError(403,'Only admin can change this.');if(b.rotateKey)await db.query("update hospitals set checkin_key=encode(gen_random_bytes(12),'hex') where id=$1",[ctx.hospitalId]);await db.query('update hospitals set self_checkin_enabled=coalesce($2,self_checkin_enabled),whatsapp_booking_enabled=coalesce($3,whatsapp_booking_enabled),public_booking_enabled=coalesce($4,public_booking_enabled) where id=$1',[ctx.hospitalId,b.selfCheckin??null,b.whatsappBooking??null,b.publicBooking??null]);await audit(db,ctx,'self_service_settings','hospital',ctx.hospitalId,{selfCheckin:b.selfCheckin,whatsappBooking:b.whatsappBooking,publicBooking:b.publicBooking,rotated:!!b.rotateKey})}
 const h=(await db.query('select name,code,self_checkin_enabled,checkin_key,whatsapp_booking_enabled,public_booking_enabled from hospitals where id=$1',[ctx.hospitalId])).rows[0];return {hospital:h.name,publicBooking:h.public_booking_enabled,selfCheckin:h.self_checkin_enabled,whatsappBooking:h.whatsapp_booking_enabled,code:h.code,key:ctx.role==='admin'||ctx.role==='reception'?h.checkin_key:null}}
const fmt=(d:Date)=>d.toLocaleString('en-IN',{timeZone:'Asia/Kolkata',weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})
/** WhatsApp "BOOK": offers next 3 free slots with the patient's usual doctor; tapping one books it (patient-initiated, so it is a real booking). */
export async function whatsappBook(db:Db,pats:{id:string;hospital_id:string}[],text:string,payload:string,now=new Date()):Promise<string[]>{
 const m=payload.match(/^BK:([0-9a-f-]{36}):(\d+)$/i)
 for(const p of pats){const h=(await db.query('select whatsapp_booking_enabled,opd_hours,name from hospitals where id=$1',[p.hospital_id])).rows[0];if(!h?.whatsapp_booking_enabled)continue
  if(m){const at=new Date(Number(m[2])*60000);const d=(await db.query("select id,full_name from users where id=$1 and hospital_id=$2 and role='doctor' and active",[m[1],p.hospital_id])).rows[0];if(!d)return ['book: doctor not found']
   const ok=(await freeSlots(db,p.hospital_id,d.id,new Date(at.getTime()+330*60000).toISOString().slice(0,10),h.opd_hours||{},null,now,200)).some(s=>s.getTime()===at.getTime())
   if(!ok){await enqueue(db,{hospitalId:p.hospital_id,patientId:p.id,kind:'booking',body:`Sorry, that slot was just taken. Reply BOOK to see new times.`});return ['book: slot gone']}
   const a=(await db.query("insert into appointments(hospital_id,patient_id,doctor_user_id,scheduled_at,status) values($1,$2,$3,$4,'scheduled') on conflict do nothing returning id",[p.hospital_id,p.id,d.id,at])).rows[0];if(!a)return ['book: conflict']
   await db.query("insert into audit_log(hospital_id,action,entity,entity_id,details) values($1,'whatsapp_booking','appointment',$2,$3)",[p.hospital_id,a.id,JSON.stringify({via:'whatsapp'})])
   await enqueue(db,{hospitalId:p.hospital_id,patientId:p.id,kind:'booking',body:`Booked: ${d.full_name}, ${fmt(at)} at ${h.name}. On arrival, scan the check-in QR at reception.`,dedupe:'bk:'+a.id});return ['booked']}
  const doc=(await db.query("select u.id,u.full_name from patient_assignments a join users u on u.id=a.doctor_user_id where a.patient_id=$1 and u.active order by a.created_at desc limit 1",[p.id]).catch(()=>({rows:[]}))).rows[0]||(await db.query("select id,full_name from users where hospital_id=$1 and role='doctor' and active order by created_at limit 1",[p.hospital_id])).rows[0];if(!doc)return ['book: no doctor']
  let slots:Date[]=[];for(let i=0;i<7&&!slots.length;i++){const day=new Date(now.getTime()+330*60000+i*864e5).toISOString().slice(0,10);slots=await freeSlots(db,p.hospital_id,doc.id,day,h.opd_hours||{},null,now,3)}
  if(!slots.length){await enqueue(db,{hospitalId:p.hospital_id,patientId:p.id,kind:'booking',body:'No free slots in the next 7 days. Please call reception.'});return ['book: none']}
  await enqueue(db,{hospitalId:p.hospital_id,patientId:p.id,kind:'booking',body:`Choose a time with ${doc.full_name}:`,buttons:slots.map(s=>({id:`BK:${doc.id}:${Math.round(s.getTime()/60000)}`,title:fmt(s).slice(0,20)}))});return ['book: offered '+slots.length]}
 return ['book: not enabled']}

/* ---------- QR self-registration (same QR, key and on/off switch as self check-in) ---------- */
const mask=(n:string)=>{const w=String(n||'').trim().split(/\s+/);return w[0]+(w.length>1?' '+w[w.length-1][0].toUpperCase()+'.':'')}
const ageOf=(d:any)=>{if(!d)return null;const t=new Date(d);if(isNaN(t.getTime()))return null;return Math.floor((Date.now()-t.getTime())/3.15576e10)}
async function guard(db:Db,hid:string,raw:unknown){let mobile:string|null=null;try{mobile=normalizeMobile(raw)}catch{};if(!mobile)throw new HttpError(400,'Enter your 10-digit mobile number.')
 const n=(await db.query("select count(*)::int n,count(*) filter (where mobile=$2 and not ok)::int f from self_checkin_attempts where hospital_id=$1 and created_at>now()-interval '15 minutes'",[hid,mobile])).rows[0]
 if(n.n>=300||n.f>=5)throw new HttpError(429,'Too many attempts. Please go to reception.');return mobile}
/** QR form: read the patient's ID card photos (front, back or both on one page) and return the fields in English.
 *  Needs the mobile first; at most 6 reads per mobile and 200 per hospital an hour. Photos are not stored. */
export async function registerIdScan(db:Db,code:string,key:string,b:any,ai:(m:any[],o:any)=>Promise<{text:string}>=chat as any){const h=await hosp(db,code,key);const mobile=await guard(db,h.id,b?.mobile)
 // The QR on the back of an Aadhaar (read on the phone) already holds the details in English: no AI needed.
 if(b?.qr){const f=parseIdQr(String(b.qr));return {...f,docType:'aadhaar',docName:docName('aadhaar')}}
 if(ai===(chat as any)&&!llmConfigured())throw new HttpError(503,'Card reading is not available. Please type your details.')
 const n=(await db.query("select count(*)::int n,count(*) filter (where mobile=$2)::int m from id_scan_log where hospital_id=$1 and created_at>now()-interval '1 hour'",[h.id,mobile])).rows[0]
 if(n.m>=6||n.n>=200)throw new HttpError(429,'Too many card reads. Please type your details.')
 await db.query('insert into id_scan_log(hospital_id,mobile) values($1,$2)',[h.id,mobile])
 return readIdImages(b?.images,b?.docType,ai as any)}
/** Step 1 of the QR form: who is registered on this mobile? Only a masked name, gender and age are shown (no record details). */
export async function registerLookup(db:Db,code:string,key:string,b:any){const h=await hosp(db,code,key);const mobile=await guard(db,h.id,b?.mobile)
 const rows=(await db.query('select id,full_name,gender,date_of_birth,allergies from patients where hospital_id=$1 and mobile=$2 order by created_at limit 6',[h.id,mobile])).rows
 await db.query('insert into self_checkin_attempts(hospital_id,mobile,ok) values($1,$2,true)',[h.id,mobile])
 return {patients:rows.map((r:any)=>({id:r.id,name:mask(r.full_name),gender:r.gender||null,age:ageOf(r.date_of_birth),allergiesOnFile:!!String(r.allergies||'').trim()}))}}
const NONE=/^(none|nil|no|na|n\/a|no known allergies|nka|nkda)\.?$/i
/** Step 2: register (or reuse) the patient, put them in a doctor's queue and return the token. */
export async function quickRegister(db:Db,code:string,key:string,b:any){const h=await hosp(db,code,key);const mobile=await guard(db,h.id,b?.mobile);const ctx=await systemCtx(db,h.id);const day=today()
 const reason=String(b?.reason||'').trim().replace(/\s+/g,' ').slice(0,300);if(reason.length<2)throw new HttpError(400,'Tell us briefly why you are here today.')
 const allergies=String(b?.allergies||'').trim().replace(/\s+/g,' ').slice(0,200)
 /** Chosen doctor (must be in OPD now) or the available doctor with the shortest queue. */
 const pickDoctor=async():Promise<string>=>{const want=String(b?.doctorId||'');if(want&&want!=='any'){await assertDoctorIn(db,h.id,want,'Please choose another doctor or "Any available doctor".');return want}
  const avail=(await doctorStatuses(db,h.id)).filter(d=>d.status==='available'&&d.online);if(!avail.length)throw new HttpError(409,'No doctor is seeing patients right now. Please go to reception.')
  const load=(await db.query("select doctor_user_id id,count(*)::int n from doctor_queue where hospital_id=$1 and visit_date=$2 and status in ('waiting','called') group by 1",[h.id,day])).rows;const n=(id:string)=>load.find((x:any)=>x.id===id)?.n||0
  return avail.slice().sort((a,b)=>n(a.id)-n(b.id))[0].id}
 let p:any,created=false,early:string|null=null
 if(b?.patientId){p=(await db.query('select id,full_name,uhid,allergies from patients where id=$1 and hospital_id=$2 and mobile=$3',[String(b.patientId),h.id,mobile]).catch(()=>({rows:[]}))).rows[0];if(!p){await db.query('insert into self_checkin_attempts(hospital_id,mobile,ok) values($1,$2,false)',[h.id,mobile]);throw new HttpError(404,'We could not find that record. Please go to reception.')}
  if(allergies&&!NONE.test(allergies)){const cur=String(p.allergies||'').trim();if(!cur.toLowerCase().includes(allergies.toLowerCase())){await db.query('update patients set allergies=$3,updated_at=now() where id=$1 and hospital_id=$2',[p.id,h.id,cur&&!NONE.test(cur)?cur+'; '+allergies:allergies]);await audit(db,ctx,'update','patient',p.id,{via:'qr_register',allergies:'added'})}}}
 else{const name=String(b?.name||'').trim().replace(/\s+/g,' ');if(name.length<2||name.length>80)throw new HttpError(400,'Enter your full name.')
  const gender=['Male','Female','Other'].includes(b?.gender)?b.gender:null;if(!gender)throw new HttpError(400,'Choose your gender.')
  let dob=String(b?.dob||'').trim();if(!dob){const a=Number(b?.age);if(!Number.isFinite(a)||a<0||a>120||String(b?.age??'').trim()==='')throw new HttpError(400,'Enter your age in years.');const d=new Date();d.setFullYear(d.getFullYear()-Math.floor(a));dob=d.toISOString().slice(0,10)}
  if(!(await findDuplicates(db,h.id,{full_name:name,mobile,date_of_birth:null})).length)early=await pickDoctor()
  const t=(v:any,max:number)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,max)||undefined
  const idNo=maskedId(b?.idType,b?.idLast4)
  const fields:any={fullName:name,mobile,gender,dateOfBirth:dob,allergies:allergies&&!NONE.test(allergies)?allergies:undefined,
   address:t(b?.address,200),city:t(b?.city,60),state:t(b?.state,60),pincode:t(b?.pincode,10),idProofType:idNo?docName(b?.idType)||undefined:undefined,idProofNumber:idNo||undefined}
  try{const r:any=await registerPatient(db,ctx,fields);p={id:r.id,full_name:r.full_name,uhid:r.uhid};created=true;await db.query('update patients set provisional=true where id=$1',[p.id]).catch(()=>{})}
  catch(e:any){const dup=e?.status===409&&(e.extra?.duplicates as any[])?.[0];if(!dup)throw e;p={id:dup.id,full_name:dup.full_name,uhid:dup.uhid}}}
 const first=String(p.full_name).split(' ')[0]
 const q=(await db.query("select q.id,q.token_no,q.visit_reason,u.full_name doctor from doctor_queue q join users u on u.id=q.doctor_user_id where q.hospital_id=$1 and q.patient_id=$2 and q.visit_date=$3 and q.status<>'checked' order by q.checked_in_at desc limit 1",[h.id,p.id,day])).rows[0]
 if(q){if(!q.visit_reason)await db.query('update doctor_queue set visit_reason=$2 where id=$1',[q.id,reason]);return {already:true,token:q.token_no,doctor:q.doctor,firstName:first,uhid:p.uhid,newPatient:created}}
 const ap=(await db.query("select id,doctor_user_id from appointments where hospital_id=$1 and patient_id=$2 and status in ('scheduled','confirmed') and scheduled_at>=$3 and scheduled_at<$4 order by scheduled_at limit 1",[h.id,p.id,istToUtc(day,0),istToUtc(day,1440)])).rows[0]
 const doctorId:string=ap?.doctor_user_id||early||await pickDoctor()
 const r=await checkIn(db,ctx,{patientId:p.id,doctorId,appointmentId:ap?.id||null})
 await db.query('update doctor_queue set visit_reason=$2,self_registered=true where id=$1',[r.id,reason])
 await audit(db,ctx,'self_register','queue',r.id,{via:'qr',token:r.token_no,newPatient:created,appointment:!!ap})
 const ahead=(await db.query("select count(*)::int n from doctor_queue where hospital_id=$1 and doctor_user_id=$2 and visit_date=$3 and status in ('waiting','called') and token_no<$4",[h.id,doctorId,day,r.token_no])).rows[0].n
 return {token:r.token_no,doctor:r.doctor,ahead,firstName:first,uhid:p.uhid,newPatient:created,appointment:!!ap}}
