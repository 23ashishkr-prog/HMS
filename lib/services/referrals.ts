/** Referral management: who sends patients in (referring doctors, clinics, labs, camps), where patients are sent out,
 *  and how much business each referrer brings. There are no commission payouts: fee-sharing for referrals is not
 *  allowed for doctors in India (NMC professional conduct rules), so the app only tracks referrals. */
import {Ctx,Db,HttpError,assertPatient,audit,opt,required,requireRole,today} from './core'
import {period} from './accounts'

const ROLES=['admin','reception','doctor','billing'] as const
export const REFERRER_KINDS=['doctor','clinic','hospital','lab','camp','other'] as const
const STATUSES=['open','seen','closed']
const DAY=/^\d{4}-\d{2}-\d{2}$/
const phone=(v:unknown)=>{const s=String(v??'').replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');if(!s)return null;if(!/^\d{10}$/.test(s))throw new HttpError(400,'Phone must be 10 digits.');return s}

export async function listReferrers(db:Db,ctx:Ctx,q:{all?:boolean}={}){requireRole(ctx,[...ROLES])
 return {referrers:(await db.query(`select r.*,(select count(*)::int from referrals x where x.referrer_id=r.id) referrals,(select max(referred_on) from referrals x where x.referrer_id=r.id) last_referral
  from referrers r where r.hospital_id=$1 and ($2 or r.active) order by r.active desc,lower(r.name)`,[ctx.hospitalId,!!q.all])).rows,kinds:REFERRER_KINDS}}

/** Create, or update when b.id is given. */
export async function saveReferrer(db:Db,ctx:Ctx,b:any){requireRole(ctx,['admin','reception'])
 const name=required(b.name,'Name').slice(0,120),kind=(REFERRER_KINDS as readonly string[]).includes(b.kind)?b.kind:'doctor'
 const email=opt(b.email);if(email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw new HttpError(400,'Email looks wrong.')
 const v=[name,kind,opt(b.specialty)?.slice(0,80)??null,opt(b.organisation)?.slice(0,120)??null,phone(b.phone),email,opt(b.city)?.slice(0,80)??null,b.active===undefined?true:!!b.active]
 const r=b.id?(await db.query('update referrers set name=$3,kind=$4,specialty=$5,organisation=$6,phone=$7,email=$8,city=$9,active=$10 where id=$1 and hospital_id=$2 returning *',[b.id,ctx.hospitalId,...v])).rows[0]
  :(await db.query('insert into referrers(hospital_id,name,kind,specialty,organisation,phone,email,city,active) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *',[ctx.hospitalId,...v])).rows[0]
 if(!r)throw new HttpError(404,'Referrer not found.')
 await audit(db,ctx,b.id?'referrer_update':'referrer_add','referrer',r.id,{name});return r}

export async function listReferrals(db:Db,ctx:Ctx,q:{from?:string;to?:string;direction?:string;referrerId?:string;patientId?:string}={}){requireRole(ctx,[...ROLES]);const p=period(q)
 const rows=(await db.query(`select x.*,p.full_name,p.uhid,p.mobile,r.name referrer_name,r.kind referrer_kind,u.full_name created_by_name
  from referrals x join patients p on p.id=x.patient_id left join referrers r on r.id=x.referrer_id left join users u on u.id=x.created_by
  where x.hospital_id=$1 and x.referred_on between $2::date and $3::date and ($4::text is null or x.direction=$4) and ($5::uuid is null or x.referrer_id=$5) and ($6::uuid is null or x.patient_id=$6)
  order by x.referred_on desc,x.created_at desc limit 1000`,[ctx.hospitalId,p.from,p.to,opt(q.direction),opt(q.referrerId),opt(q.patientId)])).rows
 return {...p,referrals:rows}}

/** In: needs a referrer. Out: needs who the patient is sent to. */
export async function addReferral(db:Db,ctx:Ctx,b:any){requireRole(ctx,[...ROLES])
 const direction=b.direction==='out'?'out':'in';const pt=await assertPatient(db,ctx,b.patientId)
 const on=DAY.test(b.referredOn||'')?b.referredOn:today();if(on>today())throw new HttpError(400,'The referral date cannot be in the future.')
 let referrerId:string|null=null
 if(direction==='in'){referrerId=required(b.referrerId,'Referred by');const r=(await db.query('select id from referrers where id=$1 and hospital_id=$2',[referrerId,ctx.hospitalId])).rows[0];if(!r)throw new HttpError(404,'Referrer not found.')}
 const to=direction==='out'?required(b.toName,'Referred to').slice(0,120):null
 const x=(await db.query(`insert into referrals(hospital_id,direction,patient_id,referrer_id,referred_on,to_name,to_specialty,to_facility,reason,notes,created_by)
  values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,[ctx.hospitalId,direction,pt.id,referrerId,on,to,direction==='out'?opt(b.toSpecialty)?.slice(0,80)??null:null,direction==='out'?opt(b.toFacility)?.slice(0,120)??null:null,opt(b.reason)?.slice(0,300)??null,opt(b.notes)?.slice(0,500)??null,ctx.userId])).rows[0]
 await audit(db,ctx,'referral_add','referral',x.id,{direction,patient:pt.uhid});return x}

export async function updateReferral(db:Db,ctx:Ctx,id:string,b:any){requireRole(ctx,[...ROLES])
 if(b.status!==undefined&&!STATUSES.includes(b.status))throw new HttpError(400,'Unknown status.')
 const x=(await db.query('update referrals set status=coalesce($3,status),notes=coalesce($4,notes) where id=$1 and hospital_id=$2 returning *',[id,ctx.hospitalId,b.status??null,b.notes===undefined?null:opt(b.notes)?.slice(0,500)??''])).rows[0]
 if(!x)throw new HttpError(404,'Referral not found.')
 await audit(db,ctx,'referral_update','referral',id,{status:b.status});return x}

/** Per referrer: patients referred in during the period, and the net amount billed to those patients from the
 *  referral date onwards (bills raised up to today). Outgoing referrals grouped by where they went. */
export async function referralSummary(db:Db,ctx:Ctx,q:{from?:string;to?:string}={}){requireRole(ctx,['admin','billing','reception']);const p=period(q)
 const byReferrer=(await db.query(`with x as (select * from referrals where hospital_id=$1 and direction='in' and referred_on between $2::date and $3::date)
  select r.id,r.name,r.kind,r.specialty,r.organisation,count(x.id)::int referrals,count(distinct x.patient_id)::int patients,
   coalesce((select round(sum(coalesce((select sum(quantity*unit_price) from invoice_items where invoice_id=i.id),0)-i.discount),2) from invoices i
     where i.hospital_id=$1 and i.status<>'cancelled' and exists(select 1 from x x2 where x2.referrer_id=r.id and x2.patient_id=i.patient_id and (i.created_at at time zone 'Asia/Kolkata')::date>=x2.referred_on)),0)::float billed
  from referrers r join x on x.referrer_id=r.id where r.hospital_id=$1 group by r.id order by referrals desc,billed desc`,[ctx.hospitalId,p.from,p.to])).rows
 const outgoing=(await db.query(`select coalesce(to_specialty,'Not stated') specialty,count(*)::int referrals,count(distinct to_name)::int doctors from referrals where hospital_id=$1 and direction='out' and referred_on between $2::date and $3::date group by 1 order by 2 desc`,[ctx.hospitalId,p.from,p.to])).rows
 return {...p,byReferrer,outgoing,totals:{in:byReferrer.reduce((s:number,r:any)=>s+r.referrals,0),out:outgoing.reduce((s:number,r:any)=>s+r.referrals,0),billed:Math.round(byReferrer.reduce((s:number,r:any)=>s+r.billed,0)*100)/100}}}
