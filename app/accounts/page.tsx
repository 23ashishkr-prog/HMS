'use client'
import {useEffect,useState} from 'react'
import ModuleShell from '@/components/ModuleShell';import AutoMsg from '@/components/AutoMsg'
import {call,inr,dt} from '@/lib/client';import {me as whoAmI} from '@/lib/client'
import {Bars,CsvButton,Kpis,PeriodBar,Period,TabBar,label,dOnly,presetPeriod,useTab} from '@/components/OpsKit'
const TABS=[['revenue','Revenue'],['pl','Profit and loss'],['expenses','Expenses'],['ledger','Day book']] as const
const qp=(p:Period)=>`from=${p.from}&to=${p.to}`
export default function Accounts(){
 const[tab,go]=useTab(TABS.map(t=>t[0])),[p,setP]=useState<Period>(presetPeriod('month')),[msg,setMsg]=useState(''),[role,setRole]=useState('')
 useEffect(()=>{whoAmI().then((m:any)=>setRole(m?.role||'')).catch(()=>{})},[])
 return <ModuleShell title="Accounts" eyebrow="Billing" description="Revenue, expenses, day book and profit and loss, from the bills and payments in Hospital Cloud.">
  <TabBar tabs={TABS} tab={tab} go={go}/>
  <PeriodBar value={p} onChange={setP}/>
  {tab==='revenue'&&<Revenue p={p} err={setMsg}/>}
  {tab==='pl'&&<ProfitLoss p={p} err={setMsg}/>}
  {tab==='expenses'&&<Expenses p={p} err={setMsg} admin={role==='admin'} ok={setMsg}/>}
  {tab==='ledger'&&<Ledger p={p} err={setMsg}/>}
  <AutoMsg msg={msg} clear={()=>setMsg('')}/>
 </ModuleShell>}

function useView(view:string,p:Period,err:(m:string)=>void){const[x,setX]=useState<any>(null)
 useEffect(()=>{setX(null);call(`/api/accounts?view=${view}&${qp(p)}`).then(setX).catch(e=>err(e.message))},[view,p.from,p.to]);return x}

function Revenue({p,err}:{p:Period;err:(m:string)=>void}){const x=useView('revenue',p,err)
 if(!x)return <div className="panel modulePanel"><p className="muted">Loading…</p></div>
 return <>
  <Kpis items={[['Billed (net)',inr(x.billed)],['Bills',x.bills],['Discounts',inr(x.discount)],['Collected',inr(x.collected)],['Refunds',inr(x.refunds)],['Counter sales',inr(x.counterSales)],['Outstanding today',inr(x.outstanding)]]}/>
  <div className="opsGrid">
   <div className="panel modulePanel"><h3>Billed by department</h3><Bars rows={x.byDepartment.map((d:any)=>({label:label(d.dept),value:d.net}))} fmt={inr}/></div>
   <div className="panel modulePanel"><h3>Collected by payment mode</h3><Bars rows={x.byMode.map((d:any)=>({label:label(d.mode),value:d.amount}))} fmt={inr}/></div>
   <div className="panel modulePanel"><h3>Billed by payer</h3><Bars rows={x.byPayer.map((d:any)=>({label:label(d.payer),value:d.net}))} fmt={inr}/></div>
   <div className="panel modulePanel"><h3>Outstanding by age</h3><Bars rows={Object.entries(x.ageing).map(([k,v])=>({label:k,value:Number(v)}))} fmt={inr}/></div>
  </div>
  <div className="panel modulePanel"><h3>Daily collections</h3><div className="actionRow"><CsvButton name={`collections_${p.from}_${p.to}`} rows={x.daily}/></div>
   <table className="dataTable"><thead><tr><th>Date</th><th className="num">Bill payments</th><th className="num">Counter sales</th><th className="num">Total</th></tr></thead>
   <tbody>{x.daily.filter((d:any)=>d.collected||d.counter).map((d:any)=><tr key={d.day}><td>{dOnly(d.day)}</td><td className="num">{inr(d.collected)}</td><td className="num">{inr(d.counter)}</td><td className="num"><b>{inr(d.collected+d.counter)}</b></td></tr>)}</tbody></table>
   {!x.daily.some((d:any)=>d.collected||d.counter)&&<p className="emptyState">No collections in this period.</p>}</div>
  <div className="panel modulePanel"><h3>Largest unpaid bills</h3>
   <table className="dataTable"><thead><tr><th>Bill</th><th>Patient</th><th>Raised</th><th className="num">Balance</th></tr></thead>
   <tbody>{x.topOutstanding.map((b:any)=><tr key={b.id}><td>{b.invoice_no}</td><td>{b.full_name}<br/><small>{b.uhid}</small></td><td>{dOnly(b.created_at)}</td><td className="num">{inr(b.balance)}</td></tr>)}</tbody></table>
   {!x.topOutstanding.length&&<p className="emptyState">No unpaid bills.</p>}</div>
 </>}

function ProfitLoss({p,err}:{p:Period;err:(m:string)=>void}){const x=useView('pl',p,err)
 if(!x)return <div className="panel modulePanel"><p className="muted">Loading…</p></div>
 const rows=[...x.income.map((i:any)=>({section:'Income',head:label(i.head),amount:i.amount})),{section:'Income',head:'Less refunds',amount:-x.refunds},...x.expenses.map((e:any)=>({section:'Expenses',head:e.category,amount:e.amount}))]
 return <>
  <Kpis items={[['Income',inr(x.totalIncome)],['Expenses',inr(x.totalExpenses)],[x.net>=0?'Profit':'Loss',inr(Math.abs(x.net))]]}/>
  <div className="panel modulePanel"><div className="actionRow"><CsvButton name={`profit_loss_${p.from}_${p.to}`} rows={[...rows,{section:'Net',head:x.net>=0?'Profit':'Loss',amount:x.net}]}/></div>
   <table className="dataTable"><tbody>
    <tr><th colSpan={2}>Income</th></tr>
    {x.income.map((i:any)=><tr key={i.head}><td>{label(i.head)}</td><td className="num">{inr(i.amount)}</td></tr>)}
    {x.refunds>0&&<tr><td>Less refunds</td><td className="num">−{inr(x.refunds)}</td></tr>}
    <tr><td><b>Total income</b></td><td className="num"><b>{inr(x.totalIncome)}</b></td></tr>
    <tr><th colSpan={2}>Expenses</th></tr>
    {x.expenses.map((e:any)=><tr key={e.category}><td>{e.category}</td><td className="num">{inr(e.amount)}</td></tr>)}
    {!x.expenses.length&&<tr><td colSpan={2} className="muted">No expenses entered for this period.</td></tr>}
    <tr><td><b>Total expenses</b></td><td className="num"><b>{inr(x.totalExpenses)}</b></td></tr>
    <tr><td><b>{x.net>=0?'Net profit':'Net loss'}</b></td><td className="num"><b>{inr(Math.abs(x.net))}</b></td></tr>
   </tbody></table><p><small className="muted">{x.basis}</small></p></div>
 </>}

const blank={spentOn:'',category:'',description:'',vendor:'',amount:'',gstAmount:'',mode:'cash',reference:''}
function Expenses({p,err,ok,admin}:{p:Period;err:(m:string)=>void;ok:(m:string)=>void;admin:boolean}){const[x,setX]=useState<any>(null),[f,setF]=useState<any>(blank),[busy,setBusy]=useState(false)
 const load=()=>call(`/api/accounts/expenses?${qp(p)}`).then(setX).catch(e=>err(e.message));useEffect(()=>{load()},[p.from,p.to])
 const inp=(k:string,l:string,o:any={})=><label>{l}<input value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})} {...o}/></label>
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);try{await call('/api/accounts/expenses','POST',f);setF({...blank,mode:f.mode,category:f.category});ok('Expense saved');load()}catch(er:any){err(er.message)}finally{setBusy(false)}}
 async function cancel(id:string){const reason=prompt('Why cancel this expense?');if(!reason)return;try{await call('/api/accounts/expenses/'+id,'DELETE',{reason});load()}catch(er:any){err(er.message)}}
 return <>
  <div className="panel modulePanel"><h3>Add expense</h3><form className="formGrid" onSubmit={save}>
   {inp('spentOn','Date',{type:'date'})}
   <label>Category *<input required list="expCats" value={f.category} onChange={e=>setF({...f,category:e.target.value})}/><datalist id="expCats">{(x?.categories||[]).map((c:string)=><option key={c} value={c}/>)}</datalist></label>
   {inp('description','Description *',{required:true})}{inp('vendor','Paid to')}
   {inp('amount','Amount ₹ (incl. GST) *',{type:'number',step:'0.01',min:'0.01',required:true})}{inp('gstAmount','of which GST ₹',{type:'number',step:'0.01',min:'0'})}
   <label>Paid by<select value={f.mode} onChange={e=>setF({...f,mode:e.target.value})}>{(x?.modes||['cash']).map((m:string)=><option key={m} value={m}>{label(m)}</option>)}</select></label>
   {inp('reference','Bill / cheque / UTR no.')}<button className="primary" disabled={busy}>Save expense</button></form></div>
  {x&&<div className="panel modulePanel"><Kpis items={[['Total',inr(x.total)],...Object.entries(x.byCategory).slice(0,5).map(([k,v])=>[k,inr(v)] as [string,string])]}/>
   <div className="actionRow"><CsvButton name={`expenses_${p.from}_${p.to}`} rows={x.expenses.filter((e:any)=>!e.cancelled_at).map((e:any)=>({no:e.expense_no,date:e.spent_on?.slice(0,10),category:e.category,description:e.description,paid_to:e.vendor||'',amount:e.amount,gst:e.gst_amount,mode:e.mode,reference:e.reference||''}))}/></div>
   <table className="dataTable"><thead><tr><th>No.</th><th>Date</th><th>Category</th><th>Description</th><th>Paid to</th><th>Mode</th><th className="num">Amount</th><th></th></tr></thead>
   <tbody>{x.expenses.map((e:any)=><tr key={e.id} className={e.cancelled_at?'cancelled':''} title={e.cancelled_at?'Cancelled: '+e.cancel_reason:''}><td>{e.expense_no}</td><td>{dOnly(e.spent_on)}</td><td>{e.category}</td><td>{e.description}{e.source_type!=='manual'&&<><br/><small className="muted">from {e.source_type}</small></>}</td><td>{e.vendor||'—'}</td><td>{label(e.mode)}{e.reference?<><br/><small>{e.reference}</small></>:null}</td><td className="num">{inr(e.amount)}</td><td>{admin&&!e.cancelled_at&&<button onClick={()=>cancel(e.id)}>Cancel</button>}</td></tr>)}</tbody></table>
   {!x.expenses.length&&<p className="emptyState">No expenses in this period.</p>}</div>}
 </>}

function Ledger({p,err}:{p:Period;err:(m:string)=>void}){const x=useView('ledger',p,err)
 if(!x)return <div className="panel modulePanel"><p className="muted">Loading…</p></div>
 const K:Record<string,string>={payment:'Bill payment',counter_sale:'Counter sale',refund:'Refund',expense:'Expense'}
 return <>
  <Kpis items={[['Money in',inr(x.totalIn)],['Money out',inr(x.totalOut)],['Net',inr(x.net)],...Object.entries(x.byMode).map(([m,v]:any)=>[label(m)+' net',inr(v.in-v.out)] as [string,string])]}/>
  <div className="panel modulePanel"><div className="actionRow"><CsvButton name={`day_book_${p.from}_${p.to}`} rows={x.entries.map((e:any)=>({when:dt(e.at),type:K[e.kind]||e.kind,reference:e.ref,party:e.party,mode:e.mode,money_in:e.money_in,money_out:e.money_out}))}/></div>
   <table className="dataTable"><thead><tr><th>When</th><th>Type</th><th>Reference</th><th>Party</th><th>Mode</th><th className="num">In</th><th className="num">Out</th></tr></thead>
   <tbody>{x.entries.map((e:any,i:number)=><tr key={i}><td>{e.kind==='expense'?dOnly(e.at):dt(e.at)}</td><td>{K[e.kind]||e.kind}</td><td>{e.ref}</td><td>{e.party}</td><td>{label(e.mode)}</td><td className="num">{e.money_in?inr(e.money_in):''}</td><td className="num">{e.money_out?inr(e.money_out):''}</td></tr>)}</tbody></table>
   {!x.entries.length&&<p className="emptyState">No money in or out in this period.</p>}</div>
 </>}
