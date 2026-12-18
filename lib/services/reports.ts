/** Reports and analytics for a period: patients, OPD, appointments, IPD and bed occupancy, emergency, lab and radiology
 *  turnaround, pharmacy, money, and a day-by-day trend. Every figure is counted from the records in the app. */
import {Ctx,Db,requireRole} from './core'
import {period,revenue} from './accounts'

const r1=(n:number)=>Math.round(n*10)/10
const inIst=(col:string)=>`(${col} at time zone 'Asia/Kolkata')::date between $2::date and $3::date`

export async function overview(db:Db,ctx:Ctx,q:{from?:string;to?:string}={}){requireRole(ctx,['admin','billing']);const p=period(q);const a=[ctx.hospitalId,p.from,p.to]
 const one=async(sql:string)=>(await db.query(sql,a)).rows[0]
 const many=async(sql:string)=>(await db.query(sql,a)).rows
 const days=Math.round((Date.parse(p.to)-Date.parse(p.from))/86400e3)+1
 const patients=await one(`select count(*)::int new_patients from patients where hospital_id=$1 and ${inIst('created_at')}`)
 const opd=await one(`select count(*)::int visits,count(distinct patient_id)::int patients from encounters where hospital_id=$1 and encounter_type='OPD' and ${inIst('created_at')}`)
 const byDoctor=await many(`select u.full_name doctor,count(*)::int visits from encounters e join users u on u.id=e.doctor_user_id where e.hospital_id=$1 and e.encounter_type='OPD' and ${inIst('e.created_at')} group by 1 order by 2 desc limit 20`)
 const appts=await many(`select status,count(*)::int n from appointments where hospital_id=$1 and ${inIst('scheduled_at')} group by 1 order by 2 desc`)
 const ipd=await one(`select (select count(*)::int from admissions where hospital_id=$1 and ${inIst('admitted_at')}) admissions,
   (select count(*)::int from admissions where hospital_id=$1 and status='discharged' and ${inIst('discharged_at')}) discharges,
   (select round(avg(extract(epoch from discharged_at-admitted_at)/86400)::numeric,1)::float from admissions where hospital_id=$1 and status='discharged' and ${inIst('discharged_at')}) avg_stay_days,
   (select count(*)::int from beds where hospital_id=$1 and active) beds`)
 // Occupancy: bed-days used in the period / (active beds × days).
 const used=Number((await one(`select coalesce(sum(extract(epoch from least(coalesce(discharged_at,now()),($3::date+1)::timestamp at time zone 'Asia/Kolkata')-greatest(admitted_at,$2::date::timestamp at time zone 'Asia/Kolkata'))/86400),0)::float d
   from admissions where hospital_id=$1 and admitted_at<($3::date+1)::timestamp at time zone 'Asia/Kolkata' and coalesce(discharged_at,now())>$2::date::timestamp at time zone 'Asia/Kolkata'`)).d)
 const occupancy=ipd.beds?r1(Math.min(100,used/(ipd.beds*days)*100)):null
 const er=await one(`select count(*)::int visits,count(*) filter (where triage_level='red')::int red,count(*) filter (where disposition='admitted')::int admitted from er_visits where hospital_id=$1 and ${inIst('arrived_at')}`)
 const diag=await many(`select category,count(*)::int orders,count(*) filter (where status='completed')::int completed,
   round(avg(extract(epoch from coalesce(verified_at,resulted_at)-ordered_at)/3600) filter (where status='completed')::numeric,1)::float tat_hours
   from diagnostic_orders where hospital_id=$1 and ${inIst('ordered_at')} group by 1`)
 const topTests=await many(`select test_name,category,count(*)::int n from diagnostic_orders where hospital_id=$1 and ${inIst('ordered_at')} group by 1,2 order by 3 desc limit 10`)
 const topDiagnoses=await many(`select coalesce(icd10_code,'') code,description,count(*)::int n from diagnoses where hospital_id=$1 and ${inIst('created_at')} group by 1,2 order by 3 desc limit 10`)
 const pharmacy=await one(`select (select count(*)::int from prescriptions where hospital_id=$1 and ${inIst('created_at')}) prescriptions,
   (select count(*)::int from prescriptions where hospital_id=$1 and dispensed_at is not null and ${inIst('dispensed_at')}) dispensed,
   (select count(*)::int from otc_sales where hospital_id=$1 and ${inIst('created_at')}) counter_sales`)
 const money=await revenue(db,ctx,p)
 const trend=await many(`with d as (select g::date dd from generate_series($2::date,$3::date,interval '1 day') g)
   select d.dd::text "day",
    (select count(*) from patients where hospital_id=$1 and (created_at at time zone 'Asia/Kolkata')::date=d.dd)::int new_patients,
    (select count(*) from encounters where hospital_id=$1 and encounter_type='OPD' and (created_at at time zone 'Asia/Kolkata')::date=d.dd)::int opd_visits,
    (select count(*) from admissions where hospital_id=$1 and (admitted_at at time zone 'Asia/Kolkata')::date=d.dd)::int admissions,
    (select count(*) from er_visits where hospital_id=$1 and (arrived_at at time zone 'Asia/Kolkata')::date=d.dd)::int er_visits,
    (select count(*) from diagnostic_orders where hospital_id=$1 and (ordered_at at time zone 'Asia/Kolkata')::date=d.dd)::int tests
   from d order by d.dd`)
 for(const t of trend){const m=money.daily.find((x:any)=>x.day===t.day);t.collected=m?Math.round((m.collected+m.counter)*100)/100:0}
 return {...p,days,patients:{new:patients.new_patients,opdVisits:opd.visits,opdPatients:opd.patients},byDoctor,appointments:appts,
  ipd:{...ipd,occupancy},er,diagnostics:diag,topTests,topDiagnoses,pharmacy,
  money:{billed:money.billed,collected:money.collected,refunds:money.refunds,counterSales:money.counterSales,outstanding:money.outstanding,byDepartment:money.byDepartment},trend}}
