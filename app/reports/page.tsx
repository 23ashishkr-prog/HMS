'use client'
import {useEffect,useState} from 'react'
import ModuleShell from '@/components/ModuleShell';import AutoMsg from '@/components/AutoMsg'
import {call,inr} from '@/lib/client'
import {Bars,CsvButton,Kpis,PeriodBar,Period,label,dOnly,presetPeriod} from '@/components/OpsKit'
const METRICS:[string,string][]=[['opd_visits','OPD visits'],['new_patients','New patients'],['admissions','Admissions'],['er_visits','Emergency visits'],['tests','Lab and radiology orders'],['collected','Collections ₹']]
export default function Reports(){const[p,setP]=useState<Period>(presetPeriod('30d')),[x,setX]=useState<any>(null),[msg,setMsg]=useState(''),[metric,setMetric]=useState('opd_visits')
 useEffect(()=>{setX(null);call(`/api/reports?from=${p.from}&to=${p.to}`).then(setX).catch(e=>setMsg(e.message))},[p.from,p.to])
 return <ModuleShell title="Reports" eyebrow="Management" description="Patients, OPD, IPD, emergency, lab, pharmacy and money for any period. Export any table to Excel as CSV.">
  <PeriodBar value={p} onChange={setP} extra={x&&<CsvButton name={`daily_${p.from}_${p.to}`} rows={x.trend}/>}/>
  {!x?<div className="panel modulePanel"><p className="muted">Loading…</p></div>:<>
   <Kpis items={[['New patients',x.patients.new],['OPD visits',x.patients.opdVisits],['Admissions',x.ipd.admissions],['Discharges',x.ipd.discharges],['Bed occupancy',x.ipd.occupancy==null?'No beds':x.ipd.occupancy+'%'],['Average stay',x.ipd.avg_stay_days==null?'—':x.ipd.avg_stay_days+' days'],['Emergency visits',x.er.visits],['Billed',inr(x.money.billed)],['Collected',inr(x.money.collected)],['Outstanding today',inr(x.money.outstanding)]]}/>
   <div className="panel modulePanel"><div className="actionRow"><h3 style={{margin:0}}>Day by day</h3><select value={metric} onChange={e=>setMetric(e.target.value)}>{METRICS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></div>
    <Trend rows={x.trend} metric={metric} money={metric==='collected'}/></div>
   <div className="opsGrid">
    <div className="panel modulePanel"><h3>OPD visits by doctor</h3><Bars rows={x.byDoctor.map((d:any)=>({label:d.doctor,value:d.visits}))}/></div>
    <div className="panel modulePanel"><h3>Billed by department</h3><Bars rows={x.money.byDepartment.map((d:any)=>({label:label(d.dept),value:d.net}))} fmt={inr}/></div>
    <div className="panel modulePanel"><h3>Appointments</h3><Bars rows={x.appointments.map((a:any)=>({label:label(a.status),value:a.n}))}/></div>
    <div className="panel modulePanel"><h3>Top diagnoses</h3><Bars rows={x.topDiagnoses.map((d:any)=>({label:(d.code?d.code+' ':'')+d.description,value:d.n}))}/></div>
    <div className="panel modulePanel"><h3>Most ordered tests</h3><Bars rows={x.topTests.map((t:any)=>({label:t.test_name,value:t.n}))}/></div>
    <div className="panel modulePanel"><h3>Lab and radiology</h3><table className="dataTable"><thead><tr><th>Type</th><th className="num">Orders</th><th className="num">Completed</th><th className="num">Avg turnaround</th></tr></thead>
     <tbody>{x.diagnostics.map((d:any)=><tr key={d.category}><td>{label(d.category)}</td><td className="num">{d.orders}</td><td className="num">{d.completed}</td><td className="num">{d.tat_hours==null?'—':d.tat_hours+' h'}</td></tr>)}</tbody></table>
     {!x.diagnostics.length&&<p className="emptyState">No orders in this period.</p>}</div>
    <div className="panel modulePanel"><h3>Pharmacy</h3><Kpis items={[['Prescriptions written',x.pharmacy.prescriptions],['Dispensed',x.pharmacy.dispensed],['Counter sales',x.pharmacy.counter_sales],['Counter sales value',inr(x.money.counterSales)]]}/></div>
    <div className="panel modulePanel"><h3>Emergency</h3><Kpis items={[['Visits',x.er.visits],['Triage red',x.er.red],['Admitted from ER',x.er.admitted]]}/></div>
   </div>
   <p><small className="muted">Period {dOnly(x.from)} to {dOnly(x.to)} ({x.days} days). Money figures include GST. Bed occupancy is bed-days used ÷ (active beds × days).</small></p>
  </>}
  <AutoMsg msg={msg} clear={()=>setMsg('')}/>
 </ModuleShell>}

/** Simple column chart, one column per day, with the value on hover and the max labelled. */
function Trend({rows,metric,money}:{rows:any[];metric:string;money:boolean}){
 const vals=rows.map(r=>Number(r[metric]||0)),max=Math.max(1,...vals),W=Math.max(rows.length*14,280),H=160
 const fmt=(n:number)=>money?inr(n):n.toLocaleString('en-IN'),total=vals.reduce((s,v)=>s+v,0)
 return <div style={{overflowX:'auto'}}><p className="muted" style={{margin:'4px 0'}}>Total {fmt(total)} · highest day {fmt(Math.max(0,...vals))}</p>
  <svg width={W} height={H+24} role="img" aria-label={`Daily values, total ${fmt(total)}`}>
   <line x1={0} y1={H} x2={W} y2={H} stroke="currentColor" opacity=".2"/>
   {rows.map((r,i)=>{const h=vals[i]/max*(H-8);return <g key={r.day}><rect x={i*(W/rows.length)+2} y={H-h} width={Math.max(2,W/rows.length-4)} height={h} rx={2} fill="var(--p-navy,#104176)"><title>{dOnly(r.day)}: {fmt(vals[i])}</title></rect>
    {(i===0||i===rows.length-1||rows.length<=14)&&<text x={i*(W/rows.length)+(W/rows.length)/2} y={H+16} fontSize="10" textAnchor="middle" fill="currentColor" opacity=".7">{r.day.slice(8)}/{r.day.slice(5,7)}</text>}</g>})}
  </svg></div>}
