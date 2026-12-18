/** Accounts: expenses, a day book of money in and out, profit and loss, and revenue (billed, collected, outstanding).
 *  Income comes from the bills, payments, refunds and counter sales already in the app; only expenses are entered here.
 *  Bill prices include GST, so every income figure here is GST-inclusive. */
import {Ctx,Db,HttpError,audit,nextCounter,num,opt,required,requireRole,today} from './core'

export const EXPENSE_CATEGORIES=['Salaries','Rent','Electricity and water','Medical supplies','Pharmacy purchases','Equipment maintenance','Housekeeping and laundry','Food and diet','Doctor fees','Marketing','Insurance','Taxes and fees','Repairs','Travel','Other'] as const
export const EXPENSE_MODES=['cash','upi','card','netbanking','cheque','other'] as const
const ROLES=['admin','billing'] as const
const DAY=/^\d{4}-\d{2}-\d{2}$/
const r2=(n:number)=>Math.round(n*100)/100

/** Period from ?from=&to= (IST dates). Defaults to this month so far. At most 400 days. */
export function period(q:{from?:string;to?:string}={}){
 const t=today();const to=DAY.test(q.to||'')?q.to!:t;const from=DAY.test(q.from||'')?q.from!:t.slice(0,8)+'01'
 if(from>to)throw new HttpError(400,'The start date is after the end date.')
 if((Date.parse(to)-Date.parse(from))/86400e3>400)throw new HttpError(400,'Choose a period of at most 400 days.')
 return {from,to}}
/** SQL condition: timestamp column falls on an IST date inside [$2,$3]. */
const inIst=(col:string)=>`(${col} at time zone 'Asia/Kolkata')::date between $2::date and $3::date`

export async function listExpenses(db:Db,ctx:Ctx,q:{from?:string;to?:string;category?:string}={}){
 requireRole(ctx,[...ROLES]);const p=period(q)
 const rows=(await db.query(`select e.*,u.full_name created_by_name from expenses e left join users u on u.id=e.created_by
  where e.hospital_id=$1 and e.spent_on between $2::date and $3::date and ($4::text is null or e.category=$4) order by e.spent_on desc,e.created_at desc limit 1000`,
  [ctx.hospitalId,p.from,p.to,opt(q.category)])).rows
 const live=rows.filter(r=>!r.cancelled_at)
 const byCategory:Record<string,number>={};for(const r of live)byCategory[r.category]=r2((byCategory[r.category]||0)+Number(r.amount))
 return {...p,expenses:rows,total:r2(live.reduce((s,r)=>s+Number(r.amount),0)),byCategory,categories:EXPENSE_CATEGORIES,modes:EXPENSE_MODES}}

/** Used by this module and by equipment / store when they book a cost. */
export async function insertExpense(db:Db,ctx:Ctx,b:any,source:{type:'manual'|'equipment'|'store';id?:string|null}={type:'manual'}){
 const spentOn=DAY.test(b.spentOn||'')?b.spentOn:today();if(spentOn>today())throw new HttpError(400,'The expense date cannot be in the future.')
 const category=required(b.category,'Category').slice(0,60),description=required(b.description,'Description').slice(0,300)
 const amount=num(b.amount,'Amount',{min:0.01,allowNull:false,max:1e9})!,gst=num(b.gstAmount,'GST amount',{max:1e9})??0
 if(gst>amount)throw new HttpError(400,'GST cannot be more than the amount.')
 const mode=(EXPENSE_MODES as readonly string[]).includes(b.mode)?b.mode:null;if(!mode)throw new HttpError(400,'Choose how it was paid.')
 const yr=spentOn.slice(0,4);const n=await nextCounter(db,ctx.hospitalId,'expense',yr);const no=`EXP-${yr}-${String(n).padStart(4,'0')}`
 const r=(await db.query(`insert into expenses(hospital_id,expense_no,spent_on,category,description,vendor,amount,gst_amount,mode,reference,source_type,source_id,created_by)
  values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
  [ctx.hospitalId,no,spentOn,category,description,opt(b.vendor)?.slice(0,120)??null,amount,gst,mode,opt(b.reference)?.slice(0,120)??null,source.type,source.id??null,ctx.userId])).rows[0]
 await audit(db,ctx,'expense_add','expense',r.id,{no,amount,category,source:source.type});return r}

export async function addExpense(db:Db,ctx:Ctx,b:any){requireRole(ctx,[...ROLES]);return insertExpense(db,ctx,b)}

/** Expenses are never deleted: an admin cancels one with a reason, and it drops out of every total. */
export async function cancelExpense(db:Db,ctx:Ctx,id:string,b:any){
 requireRole(ctx,['admin']);const reason=required(b?.reason,'Reason').slice(0,200)
 const r=(await db.query('update expenses set cancelled_at=now(),cancelled_by=$3,cancel_reason=$4 where id=$1 and hospital_id=$2 and cancelled_at is null returning id,expense_no',[id,ctx.hospitalId,ctx.userId,reason])).rows[0]
 if(!r)throw new HttpError(404,'Expense not found or already cancelled.')
 await audit(db,ctx,'expense_cancel','expense',id,{reason});return {ok:true}}

/** Day book: every rupee in (bill payments, counter sales) and out (refunds, expenses) in the period, newest first. */
export async function ledger(db:Db,ctx:Ctx,q:{from?:string;to?:string}={}){
 requireRole(ctx,[...ROLES]);const p=period(q);const a=[ctx.hospitalId,p.from,p.to]
 const rows=(await db.query(`
  select y.received_at at,'payment' kind,i.invoice_no ref,pt.full_name party,y.mode,y.amount::float money_in,0::float money_out from payments y join invoices i on i.id=y.invoice_id join patients pt on pt.id=i.patient_id where y.hospital_id=$1 and ${inIst('y.received_at')}
  union all select s.created_at,'counter_sale',s.sale_no,s.customer_name,s.payment_mode,s.total::float,0 from otc_sales s where s.hospital_id=$1 and ${inIst('s.created_at')}
  union all select f.refunded_at,'refund',i.invoice_no,pt.full_name,f.mode,0,f.amount::float from refunds f join invoices i on i.id=f.invoice_id join patients pt on pt.id=i.patient_id where f.hospital_id=$1 and ${inIst('f.refunded_at')}
  union all select (e.spent_on::timestamp at time zone 'Asia/Kolkata')+interval '12 hours','expense',e.expense_no,coalesce(e.vendor,e.category),e.mode,0,e.amount::float from expenses e where e.hospital_id=$1 and e.cancelled_at is null and e.spent_on between $2::date and $3::date
  order by 1 desc limit 3000`,a)).rows
 const byMode:Record<string,{in:number;out:number}>={}
 for(const r of rows){const m=byMode[r.mode]||(byMode[r.mode]={in:0,out:0});m.in=r2(m.in+r.money_in);m.out=r2(m.out+r.money_out)}
 const tin=r2(rows.reduce((s,r)=>s+r.money_in,0)),tout=r2(rows.reduce((s,r)=>s+r.money_out,0))
 return {...p,entries:rows,totalIn:tin,totalOut:tout,net:r2(tin-tout),byMode}}

/** Which department a bill line belongs to: the catalogue category, else where the line came from. */
const DEPT_SQL=`coalesce(sc.category,case ii.source_type when 'visit' then 'consultation' when 'dispense' then 'pharmacy' when 'bed' then 'bed' when 'surgery' then 'procedure' when 'er' then 'emergency' when 'order' then coalesce(o.category,'lab') else 'other' end)`
/** Net billed by department: each bill's discount is shared across its lines by value. Cancelled bills are left out. */
async function billedByDept(db:Db,hid:string,p:{from:string;to:string}){
 return (await db.query(`with lines as (
   select i.id inv,${DEPT_SQL} dept,ii.quantity*ii.unit_price amt,i.discount from invoices i join invoice_items ii on ii.invoice_id=i.id
   left join service_catalog sc on sc.id=ii.service_id left join diagnostic_orders o on ii.source_type='order' and o.id=ii.source_id
   where i.hospital_id=$1 and i.status<>'cancelled' and ${inIst('i.created_at')}),
  g as (select inv,sum(amt) gross from lines group by inv)
  select l.dept,round(sum(l.amt-case when g.gross>0 then least(l.discount,g.gross)*l.amt/g.gross else 0 end),2)::float net,round(sum(l.amt),2)::float gross
  from lines l join g on g.inv=l.inv group by l.dept order by 2 desc`,[hid,p.from,p.to])).rows as {dept:string;net:number;gross:number}[]}

/** Profit and loss for the period. Income is billed (accrual): bills raised in the period plus counter sales,
 *  less refunds given in the period. Expenses are those entered for the period. */
export async function profitLoss(db:Db,ctx:Ctx,q:{from?:string;to?:string}={}){
 requireRole(ctx,[...ROLES]);const p=period(q);const a=[ctx.hospitalId,p.from,p.to]
 const depts=await billedByDept(db,ctx.hospitalId,p)
 const otc=Number((await db.query(`select coalesce(sum(total),0)::float t from otc_sales where hospital_id=$1 and ${inIst('created_at')}`,a)).rows[0].t)
 const refunds=Number((await db.query(`select coalesce(sum(amount),0)::float t from refunds where hospital_id=$1 and ${inIst('refunded_at')}`,a)).rows[0].t)
 const exp=(await db.query(`select category,sum(amount)::float amount from expenses where hospital_id=$1 and cancelled_at is null and spent_on between $2::date and $3::date group by 1 order by 2 desc`,a)).rows
 const income=[...depts.map(d=>({head:d.dept,amount:d.net})),...(otc?[{head:'pharmacy counter sales',amount:r2(otc)}]:[])]
 const totalIncome=r2(income.reduce((s,x)=>s+x.amount,0)-refunds),totalExpenses=r2(exp.reduce((s:number,x:any)=>s+x.amount,0))
 return {...p,basis:'Income is the net amount billed in the period (GST-inclusive) plus counter sales, less refunds. Expenses are as entered.',income,refunds:r2(refunds),totalIncome,expenses:exp,totalExpenses,net:r2(totalIncome-totalExpenses)}}

/** Revenue: billed vs collected, by department, payment mode and payer, outstanding bills and their age. */
export async function revenue(db:Db,ctx:Ctx,q:{from?:string;to?:string}={}){
 requireRole(ctx,[...ROLES]);const p=period(q);const a=[ctx.hospitalId,p.from,p.to]
 const depts=await billedByDept(db,ctx.hospitalId,p)
 const head=(await db.query(`select count(*)::int bills,coalesce(sum(discount),0)::float discount from invoices where hospital_id=$1 and status<>'cancelled' and ${inIst('created_at')}`,a)).rows[0]
 const byMode=(await db.query(`select mode,sum(amount)::float amount,count(*)::int n from payments where hospital_id=$1 and ${inIst('received_at')} group by 1 order by 2 desc`,a)).rows
 const refunds=Number((await db.query(`select coalesce(sum(amount),0)::float t from refunds where hospital_id=$1 and ${inIst('refunded_at')}`,a)).rows[0].t)
 const otc=(await db.query(`select coalesce(sum(total),0)::float t,count(*)::int n from otc_sales where hospital_id=$1 and ${inIst('created_at')}`,a)).rows[0]
 const payer=(await db.query(`select case when exists(select 1 from insurance_claims c where c.invoice_id=i.id) or a.scheme is not null then 'insurance / scheme' else 'self-pay' end payer,count(*)::int bills,
   round(sum(coalesce((select sum(quantity*unit_price) from invoice_items where invoice_id=i.id),0)-i.discount),2)::float net
   from invoices i left join admissions a on a.id=i.admission_id where i.hospital_id=$1 and i.status<>'cancelled' and ${inIst('i.created_at')} group by 1 order by 3 desc`,a)).rows
 const daily=(await db.query(`with d as (select g::date dd from generate_series($2::date,$3::date,interval '1 day') g)
   select d.dd::text "day",coalesce((select sum(amount) from payments where hospital_id=$1 and (received_at at time zone 'Asia/Kolkata')::date=d.dd),0)::float collected,
   coalesce((select sum(total) from otc_sales where hospital_id=$1 and (created_at at time zone 'Asia/Kolkata')::date=d.dd),0)::float counter from d order by d.dd`,a)).rows
 // Outstanding is as of now, for every open bill (not only this period), grouped by age.
 const open=(await db.query(`select i.id,i.invoice_no,i.created_at,p.full_name,p.uhid,
   (coalesce((select sum(quantity*unit_price) from invoice_items where invoice_id=i.id),0)-i.discount-coalesce((select sum(amount) from payments where invoice_id=i.id),0)+coalesce((select sum(amount) from refunds where invoice_id=i.id),0))::float balance
   from invoices i join patients p on p.id=i.patient_id where i.hospital_id=$1 and i.status in ('open','partially_paid')`,[ctx.hospitalId])).rows.filter((r:any)=>r.balance>0.004)
 const ageing={'0-30 days':0,'31-60 days':0,'61-90 days':0,'over 90 days':0} as Record<string,number>
 for(const r of open){const d=(Date.now()-new Date(r.created_at).getTime())/86400e3;const k=d<=30?'0-30 days':d<=60?'31-60 days':d<=90?'61-90 days':'over 90 days';ageing[k]=r2(ageing[k]+r.balance)}
 const billed=r2(depts.reduce((s,d)=>s+d.net,0)),collected=r2(byMode.reduce((s:number,m:any)=>s+m.amount,0))
 return {...p,billed,bills:head.bills,discount:r2(head.discount),collected,refunds:r2(refunds),counterSales:r2(otc.t),counterSaleCount:otc.n,byDepartment:depts,byMode,byPayer:payer,daily,
  outstanding:r2(open.reduce((s:number,r:any)=>s+r.balance,0)),ageing,topOutstanding:open.sort((x:any,y:any)=>y.balance-x.balance).slice(0,20)}}
