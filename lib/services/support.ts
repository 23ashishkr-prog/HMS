/** Hospital support services: laundry, patient diet, housekeeping and CSSD (sterile instrument sets). */
import {Ctx,Db,HttpError,audit,nextCounter,num,opt,required,requireRole,today} from './core'

const ALL=['admin','nurse','reception','doctor'] as const
const addDays=(d:string,n:number)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400e3).toISOString().slice(0,10)

// Laundry ------------------------------------------------------------------------------------------
type Line={item:string;qty:number}
function lines(v:unknown):Line[]{const a=Array.isArray(v)?v:[];const out=new Map<string,number>()
 for(const x of a){const item=String((x as any)?.item??'').trim().slice(0,60);const q=Number((x as any)?.qty);if(!item&&!q)continue;if(!item)throw new HttpError(400,'Each line needs an item name.');if(!Number.isInteger(q)||q<0||q>100000)throw new HttpError(400,`Quantity for ${item} must be a whole number.`);out.set(item,(out.get(item)||0)+q)}
 return [...out].map(([item,qty])=>({item,qty}))}
export async function listLaundry(db:Db,ctx:Ctx,q:{open?:boolean}={}){requireRole(ctx,['admin','nurse','reception'])
 return {batches:(await db.query(`select b.*,u.full_name sent_by_name from laundry_batches b left join users u on u.id=b.sent_by where b.hospital_id=$1 and (not $2 or b.status<>'returned') order by b.status='returned',b.sent_at desc limit 300`,[ctx.hospitalId,!!q.open])).rows}}
export async function sendLaundry(db:Db,ctx:Ctx,b:any){requireRole(ctx,['admin','nurse','reception'])
 const department=required(b.department,'Ward / department').slice(0,80);const items=lines(b.items).filter(l=>l.qty>0);if(!items.length)throw new HttpError(400,'Add at least one item with a quantity.')
 const n=await nextCounter(db,ctx.hospitalId,'laundry',today().slice(0,4));const no=`LND-${today().slice(2,4)}-${String(n).padStart(4,'0')}`
 const r=(await db.query('insert into laundry_batches(hospital_id,batch_no,department,items,sent_by,notes) values($1,$2,$3,$4,$5,$6) returning *',[ctx.hospitalId,no,department,JSON.stringify(items),ctx.userId,opt(b.notes)])).rows[0]
 await audit(db,ctx,'laundry_send','laundry_batch',r.id,{no,pieces:items.reduce((s,l)=>s+l.qty,0)});return r}
/** Count what came back. Short items leave the batch "partial" so the shortfall stays visible. */
export async function receiveLaundry(db:Db,ctx:Ctx,id:string,b:any){requireRole(ctx,['admin','nurse','reception'])
 const x=(await db.query('select * from laundry_batches where id=$1 and hospital_id=$2',[id,ctx.hospitalId])).rows[0];if(!x)throw new HttpError(404,'Batch not found.')
 if(x.status==='returned')throw new HttpError(409,'This batch is already fully returned.')
 const back=lines(b.items),sent:Line[]=x.items,got=new Map(back.map(l=>[l.item,l.qty]))
 for(const l of back)if(!sent.find(s=>s.item===l.item))throw new HttpError(400,`${l.item} was not in this batch.`)
 const full=sent.every(s=>(got.get(s.item)||0)>=s.qty)
 const r=(await db.query('update laundry_batches set returned_items=$2,status=$3,returned_by=$4,returned_at=now() where id=$1 returning *',[id,JSON.stringify(sent.map(s=>({item:s.item,qty:got.get(s.item)||0}))),full?'returned':'partial',ctx.userId])).rows[0]
 await audit(db,ctx,'laundry_receive','laundry_batch',id,{status:r.status});return r}

// Diet ---------------------------------------------------------------------------------------------
export const DIETS=['Normal','Soft','Semi-solid','Liquid','Clear liquid','Diabetic','Low salt','Renal','Cardiac','High protein','Nil by mouth'] as const
export const MEALS=['early_tea','breakfast','lunch','evening_snack','dinner'] as const
/** Every admitted patient with their current diet, plus the kitchen count per meal. */
export async function dietBoard(db:Db,ctx:Ctx){requireRole(ctx,[...ALL])
 const rows=(await db.query(`select a.id admission_id,a.admission_no,p.id patient_id,p.full_name,p.uhid,p.allergies,b.ward,b.bed_no,d.id diet_id,d.diet,d.meals,d.instructions,d.created_at diet_since
  from admissions a join patients p on p.id=a.patient_id join beds b on b.id=a.bed_id left join diet_orders d on d.admission_id=a.id and d.active
  where a.hospital_id=$1 and a.status='admitted' order by b.ward,b.bed_no`,[ctx.hospitalId])).rows
 const kitchen:Record<string,Record<string,number>>={}
 for(const r of rows){if(!r.diet||r.diet==='Nil by mouth')continue;for(const m of r.meals||[]){(kitchen[m]||(kitchen[m]={}))[r.diet]=((kitchen[m]||{})[r.diet]||0)+1}}
 return {patients:rows,kitchen,diets:DIETS,meals:MEALS}}
export async function setDiet(db:Db,ctx:Ctx,b:any){requireRole(ctx,['admin','nurse','doctor'])
 const a=(await db.query("select id,patient_id,status from admissions where id=$1 and hospital_id=$2",[required(b.admissionId,'Admission'),ctx.hospitalId])).rows[0];if(!a)throw new HttpError(404,'Admission not found.');if(a.status!=='admitted')throw new HttpError(409,'The patient is not admitted.')
 const diet=required(b.diet,'Diet').slice(0,60)
 const meals=diet==='Nil by mouth'?[]:(Array.isArray(b.meals)?b.meals:[]).filter((m:string)=>(MEALS as readonly string[]).includes(m));if(diet!=='Nil by mouth'&&!meals.length)throw new HttpError(400,'Choose at least one meal.')
 await db.query('update diet_orders set active=false,stopped_at=now(),stopped_by=$2 where admission_id=$1 and active',[a.id,ctx.userId])
 const r=(await db.query('insert into diet_orders(hospital_id,admission_id,patient_id,diet,meals,instructions,ordered_by) values($1,$2,$3,$4,$5,$6,$7) returning *',[ctx.hospitalId,a.id,a.patient_id,diet,meals,opt(b.instructions)?.slice(0,300)??null,ctx.userId])).rows[0]
 await audit(db,ctx,'diet_set','admission',a.id,{diet});return r}

// Housekeeping -------------------------------------------------------------------------------------
export const TASK_KINDS=['routine','discharge','spill','deep','other'] as const
export async function listTasks(db:Db,ctx:Ctx,q:{all?:boolean}={}){requireRole(ctx,[...ALL])
 return {tasks:(await db.query(`select t.*,b.ward,b.bed_no,u.full_name created_by_name from housekeeping_tasks t left join beds b on b.id=t.bed_id left join users u on u.id=t.created_by
  where t.hospital_id=$1 and ($2 or t.status<>'done' or t.done_at>now()-interval '1 day') order by t.status='done',t.priority='normal',t.created_at limit 500`,[ctx.hospitalId,!!q.all])).rows}}
export async function addTask(db:Db,ctx:Ctx,b:any){requireRole(ctx,[...ALL])
 let bedId:string|null=opt(b.bedId),area=opt(b.area)
 if(bedId){const bed=(await db.query('select id,ward,bed_no from beds where id=$1 and hospital_id=$2',[bedId,ctx.hospitalId])).rows[0];if(!bed)throw new HttpError(404,'Bed not found.');area=area||`${bed.ward} · bed ${bed.bed_no}`}
 if(!area)throw new HttpError(400,'Area is required.')
 const kind=(TASK_KINDS as readonly string[]).includes(b.kind)?b.kind:'routine',priority=b.priority==='urgent'||kind==='spill'?'urgent':'normal'
 const r=(await db.query('insert into housekeeping_tasks(hospital_id,area,bed_id,kind,priority,assigned_to,notes,created_by) values($1,$2,$3,$4,$5,$6,$7,$8) returning *',[ctx.hospitalId,area.slice(0,120),bedId,kind,priority,opt(b.assignedTo)?.slice(0,80)??null,opt(b.notes)?.slice(0,300)??null,ctx.userId])).rows[0]
 return r}
export async function updateTask(db:Db,ctx:Ctx,id:string,b:any){requireRole(ctx,[...ALL])
 const st=b.status;if(st!==undefined&&!['pending','in_progress','done'].includes(st))throw new HttpError(400,'Unknown status.')
 const r=(await db.query(`update housekeeping_tasks set status=coalesce($3,status),assigned_to=coalesce($4,assigned_to),
   done_at=case when $3='done' then now() when $3 is not null then null else done_at end,done_by=case when $3='done' then $5::uuid when $3 is not null then null else done_by end
   where id=$1 and hospital_id=$2 returning *`,[id,ctx.hospitalId,st??null,opt(b.assignedTo),ctx.userId])).rows[0]
 if(!r)throw new HttpError(404,'Task not found.');return r}
/** Called when a patient is discharged: the bed needs cleaning before the next admission, and the diet stops. */
export async function onDischarge(db:Db,hospitalId:string,admissionId:string,userId:string){
 const a=(await db.query('select a.id,a.bed_id,b.ward,b.bed_no from admissions a join beds b on b.id=a.bed_id where a.id=$1 and a.hospital_id=$2',[admissionId,hospitalId])).rows[0];if(!a)return
 await db.query(`insert into housekeeping_tasks(hospital_id,area,bed_id,kind,priority,source_id,created_by) values($1,$2,$3,'discharge','urgent',$4,$5) on conflict do nothing`,[hospitalId,`${a.ward} · bed ${a.bed_no}`,a.bed_id,admissionId,userId])
 await db.query('update diet_orders set active=false,stopped_at=now(),stopped_by=$2 where admission_id=$1 and active',[admissionId,userId])}

// CSSD ---------------------------------------------------------------------------------------------
export const STERILE_METHODS=['steam','eto','plasma','dry_heat','chemical'] as const
export async function cssdBoard(db:Db,ctx:Ctx){requireRole(ctx,['admin','nurse','doctor'])
 const sets=(await db.query(`select s.*,(select count(*)::int from cssd_cycles c where c.set_id=s.id and c.status='sterile' and c.expires_on>=$2::date) ready from cssd_sets s where s.hospital_id=$1 order by s.active desc,lower(s.name)`,[ctx.hospitalId,today()])).rows
 const cycles=(await db.query(`select c.*,s.name set_name,s.code set_code,(c.status='sterile' and c.expires_on<$2::date) expired from cssd_cycles c join cssd_sets s on s.id=c.set_id
  where c.hospital_id=$1 and (c.status in ('sterile','issued') or c.sterilized_at>now()-interval '14 days') order by c.sterilized_at desc limit 400`,[ctx.hospitalId,today()])).rows
 return {sets,cycles,methods:STERILE_METHODS}}
export async function saveSet(db:Db,ctx:Ctx,b:any){requireRole(ctx,['admin','nurse'])
 const code=required(b.code,'Set code').slice(0,30).toUpperCase(),name=required(b.name,'Set name').slice(0,120);const life=Math.round(num(b.shelfLifeDays,'Shelf life',{min:1,max:365})??30)
 const v=[code,name,opt(b.department),opt(b.contents)?.slice(0,1000)??null,life,b.active===undefined?true:!!b.active]
 try{const r=b.id?(await db.query('update cssd_sets set code=$3,name=$4,department=$5,contents=$6,shelf_life_days=$7,active=$8 where id=$1 and hospital_id=$2 returning *',[b.id,ctx.hospitalId,...v])).rows[0]
  :(await db.query('insert into cssd_sets(hospital_id,code,name,department,contents,shelf_life_days,active) values($1,$2,$3,$4,$5,$6,$7) returning *',[ctx.hospitalId,...v])).rows[0]
  if(!r)throw new HttpError(404,'Set not found.');return r}
 catch(e:any){if(e?.code==='23505')throw new HttpError(409,'Set code '+code+' is already used.');throw e}}
/** Record a sterilisation cycle for a set. A failed indicator marks the load failed: it can never be issued. */
export async function sterilize(db:Db,ctx:Ctx,b:any){requireRole(ctx,['admin','nurse'])
 const s=(await db.query('select * from cssd_sets where id=$1 and hospital_id=$2',[required(b.setId,'Set'),ctx.hospitalId])).rows[0];if(!s)throw new HttpError(404,'Set not found.');if(!s.active)throw new HttpError(409,'This set is inactive.')
 const method=(STERILE_METHODS as readonly string[]).includes(b.method)?b.method:null;if(!method)throw new HttpError(400,'Choose the sterilisation method.')
 if(typeof b.indicatorPassed!=='boolean')throw new HttpError(400,'Record whether the indicator passed.')
 const n=await nextCounter(db,ctx.hospitalId,'cssd',today().slice(0,4));const no=`CS-${today().slice(2,4)}-${String(n).padStart(5,'0')}`
 const r=(await db.query('insert into cssd_cycles(hospital_id,cycle_no,set_id,method,load_no,indicator_passed,sterilized_by,expires_on,status,notes) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *',
  [ctx.hospitalId,no,s.id,method,opt(b.loadNo)?.slice(0,40)??null,b.indicatorPassed,ctx.userId,addDays(today(),s.shelf_life_days),b.indicatorPassed?'sterile':'failed',opt(b.notes)?.slice(0,300)??null])).rows[0]
 await audit(db,ctx,'cssd_sterilize','cssd_cycle',r.id,{no,set:s.code,passed:b.indicatorPassed});return r}
export async function moveCycle(db:Db,ctx:Ctx,id:string,b:any){requireRole(ctx,['admin','nurse'])
 const c=(await db.query('select * from cssd_cycles where id=$1 and hospital_id=$2',[id,ctx.hospitalId])).rows[0];if(!c)throw new HttpError(404,'Cycle not found.')
 if(b.action==='issue'){if(c.status!=='sterile')throw new HttpError(409,'Only a sterile set can be issued.');const exp=(c.expires_on instanceof Date?c.expires_on.toISOString():String(c.expires_on)).slice(0,10);if(exp<today())throw new HttpError(409,'Sterility has expired. Reprocess this set.')
  const to=required(b.issuedTo,'Issued to').slice(0,80);await db.query("update cssd_cycles set status='issued',issued_to=$2,issued_at=now(),issued_by=$3 where id=$1",[id,to,ctx.userId])}
 else if(b.action==='return'){if(c.status!=='issued')throw new HttpError(409,'Only an issued set can come back.');await db.query("update cssd_cycles set status='returned',returned_at=now() where id=$1",[id])}
 else throw new HttpError(400,'Unknown action.')
 await audit(db,ctx,'cssd_'+b.action,'cssd_cycle',id,{});return (await db.query('select * from cssd_cycles where id=$1',[id])).rows[0]}
