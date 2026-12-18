/** Equipment maintenance: an asset register, preventive maintenance and calibration schedules, breakdown jobs,
 *  warranty / AMC expiry, and the cost of each job (optionally booked as an expense in Accounts). */
import {Ctx,Db,HttpError,audit,nextCounter,num,opt,required,requireRole,today} from './core'
import {insertExpense} from './accounts'

const VIEW=['admin','nurse','lab','doctor'] as const
export const EQUIPMENT_STATUSES=['in_service','under_repair','out_of_service','retired'] as const
export const JOB_KINDS=['preventive','breakdown','calibration','inspection'] as const
const DAY=/^\d{4}-\d{2}-\d{2}$/
const day=(v:unknown,name:string)=>{const s=opt(v);if(!s)return null;if(!DAY.test(s)||isNaN(Date.parse(s)))throw new HttpError(400,name+' must be a date.');return s}
const addDays=(d:string,n:number)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400e3).toISOString().slice(0,10)
const ymd=(v:any)=>v?(v instanceof Date?v.toISOString():String(v)).slice(0,10):null

/** Next due dates, counted from the last service (or purchase / registration when never serviced). */
export function dueDates(e:any){const base=ymd(e.purchase_date)||ymd(e.created_at)||today()
 const pm=e.pm_interval_days?addDays(ymd(e.last_pm_on)||base,e.pm_interval_days):null
 const cal=e.calibration_interval_days?addDays(ymd(e.last_calibrated_on)||base,e.calibration_interval_days):null
 return {nextPm:pm,nextCalibration:cal}}

export async function listEquipment(db:Db,ctx:Ctx,q:{status?:string;department?:string}={}){requireRole(ctx,[...VIEW])
 const rows=(await db.query(`select e.*,(select count(*)::int from equipment_jobs j where j.equipment_id=e.id and j.status in ('open','in_progress')) open_jobs
  from equipment e where e.hospital_id=$1 and ($2::text is null or e.status=$2) and ($3::text is null or e.department=$3) order by e.status='retired',lower(e.name)`,[ctx.hospitalId,opt(q.status),opt(q.department)])).rows
 const t=today(),soon=addDays(t,14),soon30=addDays(t,30)
 const equipment=rows.map((e:any)=>{const d=dueDates(e);const alerts:string[]=[]
  if(e.status!=='retired'){if(d.nextPm&&d.nextPm<=soon)alerts.push(d.nextPm<t?'Maintenance overdue':'Maintenance due soon')
   if(d.nextCalibration&&d.nextCalibration<=soon)alerts.push(d.nextCalibration<t?'Calibration overdue':'Calibration due soon')
   const w=ymd(e.warranty_until),a=ymd(e.amc_until);if(w&&w>=t&&w<=soon30)alerts.push('Warranty ends soon');if(a&&a<=soon30)alerts.push(a<t?'AMC expired':'AMC ends soon')}
  return {...e,...d,alerts}})
 const departments=[...new Set(rows.map((e:any)=>e.department).filter(Boolean))].sort()
 return {equipment,departments,counts:{total:rows.length,underRepair:rows.filter((e:any)=>e.status==='under_repair').length,alerts:equipment.filter(e=>e.alerts.length).length}}}

/** Create, or update when b.id is given. Admin only. */
export async function saveEquipment(db:Db,ctx:Ctx,b:any){requireRole(ctx,['admin'])
 const name=required(b.name,'Name').slice(0,120),tag=required(b.assetTag,'Asset tag').slice(0,40)
 const status=b.status===undefined?'in_service':b.status;if(!(EQUIPMENT_STATUSES as readonly string[]).includes(status))throw new HttpError(400,'Unknown status.')
 const iv=(v:unknown,n:string)=>{const x=num(v,n,{min:1,max:3650});return x==null?null:Math.round(x)}
 const v=[tag,name,opt(b.category),opt(b.department),opt(b.location),opt(b.make),opt(b.model),opt(b.serialNo),opt(b.vendor),opt(b.vendorPhone),
  day(b.purchaseDate,'Purchase date'),num(b.purchaseCost,'Purchase cost',{max:1e10}),day(b.warrantyUntil,'Warranty end'),day(b.amcUntil,'AMC end'),
  iv(b.pmIntervalDays,'Maintenance interval'),iv(b.calibrationIntervalDays,'Calibration interval'),day(b.lastPmOn,'Last maintenance'),day(b.lastCalibratedOn,'Last calibration'),status,opt(b.notes)]
 const cols='asset_tag,name,category,department,location,make,model,serial_no,vendor,vendor_phone,purchase_date,purchase_cost,warranty_until,amc_until,pm_interval_days,calibration_interval_days,last_pm_on,last_calibrated_on,status,notes'
 let r:any
 try{r=b.id?(await db.query(`update equipment set (${cols})=(${v.map((_,i)=>'$'+(i+3)).join(',')}) where id=$1 and hospital_id=$2 returning *`,[b.id,ctx.hospitalId,...v])).rows[0]
  :(await db.query(`insert into equipment(hospital_id,${cols}) values($1,${v.map((_,i)=>'$'+(i+2)).join(',')}) returning *`,[ctx.hospitalId,...v])).rows[0]}
 catch(e:any){if(e?.code==='23505')throw new HttpError(409,'Another item already has asset tag '+tag+'.');throw e}
 if(!r)throw new HttpError(404,'Equipment not found.')
 await audit(db,ctx,b.id?'equipment_update':'equipment_add','equipment',r.id,{tag,name});return r}

export async function listJobs(db:Db,ctx:Ctx,q:{equipmentId?:string;open?:boolean}={}){requireRole(ctx,[...VIEW])
 return {jobs:(await db.query(`select j.*,e.name equipment_name,e.asset_tag,e.department,u.full_name reported_by_name from equipment_jobs j join equipment e on e.id=j.equipment_id left join users u on u.id=j.reported_by
  where j.hospital_id=$1 and ($2::uuid is null or j.equipment_id=$2) and (not $3 or j.status in ('open','in_progress')) order by j.status in ('done','cancelled'),j.reported_at desc limit 500`,[ctx.hospitalId,opt(q.equipmentId),!!q.open])).rows}}

/** Anyone who uses the equipment can report a breakdown; admin also schedules preventive work and calibration. */
export async function openJob(db:Db,ctx:Ctx,b:any){requireRole(ctx,[...VIEW])
 const kind=(JOB_KINDS as readonly string[]).includes(b.kind)?b.kind:'breakdown';if(kind!=='breakdown')requireRole(ctx,['admin'])
 const e=(await db.query('select id,name,asset_tag,status from equipment where id=$1 and hospital_id=$2',[required(b.equipmentId,'Equipment'),ctx.hospitalId])).rows[0];if(!e)throw new HttpError(404,'Equipment not found.')
 if(e.status==='retired')throw new HttpError(409,'This equipment is retired.')
 const problem=kind==='breakdown'?required(b.problem,'What is wrong').slice(0,500):opt(b.problem)?.slice(0,500)??null
 const n=await nextCounter(db,ctx.hospitalId,'equipment_job');const no='EQJ-'+String(n).padStart(5,'0')
 const j=(await db.query('insert into equipment_jobs(hospital_id,equipment_id,job_no,kind,problem,reported_by) values($1,$2,$3,$4,$5,$6) returning *',[ctx.hospitalId,e.id,no,kind,problem,ctx.userId])).rows[0]
 if(kind==='breakdown')await db.query("update equipment set status='under_repair' where id=$1 and status='in_service'",[e.id])
 await audit(db,ctx,'equipment_job_open','equipment_job',j.id,{no,kind,equipment:e.asset_tag});return j}

/** Move a job on: in_progress, done (with the work and cost) or cancelled. Admin only.
 *  Done preventive / calibration work resets the schedule; when no breakdown is left open the item is back in service.
 *  With bookExpense and a cost, the cost goes to Accounts under "Equipment maintenance". */
export async function updateJob(db:Db,ctx:Ctx,id:string,b:any){requireRole(ctx,['admin'])
 const j=(await db.query('select j.*,e.name,e.asset_tag from equipment_jobs j join equipment e on e.id=j.equipment_id where j.id=$1 and j.hospital_id=$2',[id,ctx.hospitalId])).rows[0];if(!j)throw new HttpError(404,'Job not found.')
 if(['done','cancelled'].includes(j.status))throw new HttpError(409,'This job is already closed.')
 const st=b.status;if(!['in_progress','done','cancelled'].includes(st))throw new HttpError(400,'Unknown status.')
 if(st==='in_progress'){await db.query("update equipment_jobs set status='in_progress' where id=$1",[id])}
 else if(st==='cancelled'){await db.query("update equipment_jobs set status='cancelled',closed_by=$2,work_done=$3 where id=$1",[id,ctx.userId,opt(b.workDone)])}
 else{const doneOn=day(b.doneOn,'Done on')||today();if(doneOn>today())throw new HttpError(400,'The date cannot be in the future.')
  const cost=num(b.cost,'Cost',{max:1e9});const work=required(b.workDone,'Work done').slice(0,1000)
  let expenseId:string|null=null
  if(b.bookExpense&&cost&&cost>0){const ex=await insertExpense(db,ctx,{spentOn:doneOn,category:'Equipment maintenance',description:`${j.job_no} ${j.name} (${j.asset_tag})`,vendor:opt(b.doneBy),amount:cost,mode:b.mode||'other',reference:opt(b.reference)},{type:'equipment',id});expenseId=ex.id}
  await db.query("update equipment_jobs set status='done',done_on=$2,done_by=$3,work_done=$4,cost=$5,expense_id=$6,closed_by=$7 where id=$1",[id,doneOn,opt(b.doneBy),work,cost,expenseId,ctx.userId])
  if(j.kind==='preventive')await db.query('update equipment set last_pm_on=greatest(coalesce(last_pm_on,$2::date),$2::date) where id=$1',[j.equipment_id,doneOn])
  if(j.kind==='calibration')await db.query('update equipment set last_calibrated_on=greatest(coalesce(last_calibrated_on,$2::date),$2::date) where id=$1',[j.equipment_id,doneOn])}
 if(st!=='in_progress'){const left=(await db.query("select count(*)::int n from equipment_jobs where equipment_id=$1 and kind='breakdown' and status in ('open','in_progress')",[j.equipment_id])).rows[0].n
  if(!left)await db.query("update equipment set status='in_service' where id=$1 and status='under_repair'",[j.equipment_id])}
 await audit(db,ctx,'equipment_job_'+st,'equipment_job',id,{no:j.job_no});return (await db.query('select * from equipment_jobs where id=$1',[id])).rows[0]}
