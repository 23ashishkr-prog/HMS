/** Nurse shift handover. The outgoing nurse writes a handover for one patient (admission) or a whole ward: a summary and
 *  what is still pending. The next shift sees open handovers for the ward and acknowledges each one (not their own). */
import {Ctx,Db,HttpError,audit,opt,required,requireRole} from './core'
const WRITE=['nurse','doctor','admin'] as const
export const SHIFTS=['morning','evening','night'] as const
/** The shift a time falls in (IST): morning 07–14, evening 14–21, night 21–07. */
export function shiftAt(d=new Date()){const h=new Date(d.getTime()+330*60000).getUTCHours();return h>=7&&h<14?'morning':h>=14&&h<21?'evening':'night'}
export async function writeHandover(db:Db,ctx:Ctx,b:any){requireRole(ctx,[...WRITE]);const summary=required(b.summary,'Handover summary').slice(0,2000);let ward=opt(b.ward),admissionId=opt(b.admissionId)
 if(admissionId){const a=(await db.query("select a.id,a.status,bd.ward from admissions a join beds bd on bd.id=a.bed_id where a.id=$1 and a.hospital_id=$2",[admissionId,ctx.hospitalId])).rows[0];if(!a)throw new HttpError(404,'Admission not found.');if(a.status!=='admitted')throw new HttpError(409,'This patient has been discharged.');ward=a.ward}
 else{if(!ward)throw new HttpError(400,'Pick a patient or a ward.');const w=(await db.query('select ward from beds where hospital_id=$1 and lower(ward)=lower($2) and active limit 1',[ctx.hospitalId,ward])).rows[0];if(!w)throw new HttpError(404,'Ward not found.');ward=w.ward}
 const shift=opt(b.shift)||shiftAt();if(!SHIFTS.includes(shift as any))throw new HttpError(400,'Shift must be morning, evening or night.')
 const r=(await db.query('insert into nursing_handovers(hospital_id,ward,admission_id,shift,summary,pending,written_by) values($1,$2,$3,$4,$5,$6,$7) returning *',[ctx.hospitalId,ward,admissionId,shift,summary,opt(b.pending)?.slice(0,2000)||null,ctx.userId])).rows[0]
 await audit(db,ctx,'handover_write','nursing_handover',r.id,{ward,admissionId,shift});return r}
/** Open handovers (not yet acknowledged) plus the last 24 hours, newest first; optionally for one ward. */
export async function listHandovers(db:Db,ctx:Ctx,q:{ward?:string|null}={}){requireRole(ctx,[...WRITE]);return (await db.query(`select h.*,w.full_name written_by_name,k.full_name ack_by_name,p.full_name patient_name,p.uhid,bd.bed_no
 from nursing_handovers h join users w on w.id=h.written_by left join users k on k.id=h.ack_by left join admissions a on a.id=h.admission_id left join patients p on p.id=a.patient_id left join beds bd on bd.id=a.bed_id
 where h.hospital_id=$1 and ($2::text is null or lower(h.ward)=lower($2)) and (h.ack_at is null or h.written_at>now()-interval '24 hours') order by (h.ack_at is null) desc,h.written_at desc limit 200`,[ctx.hospitalId,opt(q.ward)])).rows}
export async function ackHandover(db:Db,ctx:Ctx,id:string,b:any={}){requireRole(ctx,[...WRITE]);const h=(await db.query('select * from nursing_handovers where id=$1 and hospital_id=$2',[id,ctx.hospitalId])).rows[0];if(!h)throw new HttpError(404,'Handover not found.')
 if(h.ack_at)throw new HttpError(409,'Already acknowledged.');if(h.written_by===ctx.userId)throw new HttpError(409,'The next shift acknowledges a handover, not the nurse who wrote it.')
 const r=(await db.query('update nursing_handovers set ack_by=$2,ack_at=now(),ack_note=$3 where id=$1 returning *',[id,ctx.userId,opt(b.note)?.slice(0,500)||null])).rows[0];await audit(db,ctx,'handover_ack','nursing_handover',id,{});return r}
