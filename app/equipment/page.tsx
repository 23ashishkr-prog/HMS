'use client'
import {useEffect,useState} from 'react'
import ModuleShell from '@/components/ModuleShell';import AutoMsg from '@/components/AutoMsg'
import {call,inr,dt,me as whoAmI} from '@/lib/client'
import {CsvButton,Kpis,TabBar,label,dOnly,useTab} from '@/components/OpsKit'
const TABS=[['register','Equipment'],['jobs','Jobs'],['add','Add or edit']] as const
const blank:any={id:'',assetTag:'',name:'',category:'',department:'',location:'',make:'',model:'',serialNo:'',vendor:'',vendorPhone:'',purchaseDate:'',purchaseCost:'',warrantyUntil:'',amcUntil:'',pmIntervalDays:'',calibrationIntervalDays:'',lastPmOn:'',lastCalibratedOn:'',status:'in_service',notes:''}
const fromRow=(e:any)=>({id:e.id,assetTag:e.asset_tag,name:e.name,category:e.category||'',department:e.department||'',location:e.location||'',make:e.make||'',model:e.model||'',serialNo:e.serial_no||'',vendor:e.vendor||'',vendorPhone:e.vendor_phone||'',purchaseDate:e.purchase_date?.slice(0,10)||'',purchaseCost:e.purchase_cost??'',warrantyUntil:e.warranty_until?.slice(0,10)||'',amcUntil:e.amc_until?.slice(0,10)||'',pmIntervalDays:e.pm_interval_days??'',calibrationIntervalDays:e.calibration_interval_days??'',lastPmOn:e.last_pm_on?.slice(0,10)||'',lastCalibratedOn:e.last_calibrated_on?.slice(0,10)||'',status:e.status,notes:e.notes||''})
export default function Equipment(){
 const[tab,go]=useTab(TABS.map(t=>t[0])),[x,setX]=useState<any>(null),[jobs,setJobs]=useState<any[]>([]),[msg,setMsg]=useState(''),[role,setRole]=useState(''),[f,setF]=useState<any>(blank),[filter,setFilter]=useState('')
 const admin=role==='admin'
 const load=()=>{call('/api/equipment').then(setX).catch(e=>setMsg(e.message));call('/api/equipment/jobs').then(r=>setJobs(r.jobs)).catch(e=>setMsg(e.message))}
 useEffect(()=>{whoAmI().then((m:any)=>setRole(m?.role||'')).catch(()=>{});load()},[])
 async function report(e:any,kind='breakdown'){const problem=prompt(kind==='breakdown'?`What is wrong with ${e.name}?`:`Notes for this ${kind} job (optional)`);if(problem===null||(kind==='breakdown'&&!problem.trim()))return
  try{await call('/api/equipment/jobs','POST',{equipmentId:e.id,kind,problem});setMsg(kind==='breakdown'?'Breakdown reported':'Job opened');load()}catch(er:any){setMsg(er.message)}}
 async function save(ev:React.FormEvent){ev.preventDefault();try{const b={...f};if(!b.id)delete b.id;await call('/api/equipment','POST',b);setF(blank);setMsg('Saved');load();go('register')}catch(er:any){setMsg(er.message)}}
 const inp=(k:string,l:string,o:any={})=><label>{l}<input value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})} {...o}/></label>
 const list=(x?.equipment||[]).filter((e:any)=>!filter||(filter==='alerts'?e.alerts.length:e.status===filter))
 return <ModuleShell title="Equipment" eyebrow="Management" description="Asset register, maintenance and calibration schedules, breakdowns and repair costs.">
  <TabBar tabs={admin?TABS:TABS.slice(0,2)} tab={tab} go={go}/>
  {tab==='register'&&x&&<>
   <Kpis items={[['Equipment',x.counts.total],['Under repair',x.counts.underRepair],['Needing attention',x.counts.alerts],['Open jobs',jobs.filter(j=>['open','in_progress'].includes(j.status)).length]]}/>
   <div className="panel modulePanel"><div className="actionRow"><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All equipment</option><option value="alerts">Needing attention</option>{['in_service','under_repair','out_of_service','retired'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select>
    <CsvButton name="equipment" rows={list.map((e:any)=>({asset_tag:e.asset_tag,name:e.name,department:e.department||'',make:e.make||'',model:e.model||'',serial:e.serial_no||'',status:e.status,next_maintenance:e.nextPm||'',next_calibration:e.nextCalibration||'',warranty_until:e.warranty_until?.slice(0,10)||'',amc_until:e.amc_until?.slice(0,10)||''}))}/></div>
    <table className="dataTable"><thead><tr><th>Equipment</th><th>Department</th><th>Status</th><th>Next maintenance</th><th>Next calibration</th><th>Warranty / AMC</th><th></th></tr></thead>
    <tbody>{list.map((e:any)=><tr key={e.id} className={e.status==='retired'?'cancelled':''}><td><b>{e.name}</b><br/><small>{e.asset_tag}{e.make?' · '+e.make:''}{e.model?' '+e.model:''}</small>{e.alerts.map((a:string)=><div key={a}><span className="pill warnPill">{a}</span></div>)}</td>
     <td>{e.department||'—'}{e.location?<><br/><small>{e.location}</small></>:null}</td><td><span className={'pill'+(e.status==='in_service'?' okPill':e.status==='retired'?'':' warnPill')}>{label(e.status)}</span>{e.open_jobs?<><br/><small>{e.open_jobs} open job{e.open_jobs>1?'s':''}</small></>:null}</td>
     <td>{e.nextPm?dOnly(e.nextPm):'Not set'}</td><td>{e.nextCalibration?dOnly(e.nextCalibration):'Not set'}</td><td>{e.warranty_until?'Warranty '+dOnly(e.warranty_until):''}{e.amc_until?<><br/>AMC {dOnly(e.amc_until)}</>:null}{!e.warranty_until&&!e.amc_until?'—':null}</td>
     <td>{e.status!=='retired'&&<button onClick={()=>report(e)}>Report breakdown</button>}{admin&&e.status!=='retired'&&<><button onClick={()=>report(e,'preventive')}>Maintenance job</button><button onClick={()=>report(e,'calibration')}>Calibration job</button></>}{admin&&<button onClick={()=>{setF(fromRow(e));go('add')}}>Edit</button>}</td></tr>)}</tbody></table>
    {!list.length&&<p className="emptyState">{x.counts.total?'Nothing matches this filter.':'No equipment registered yet.'}</p>}</div></>}
  {tab==='jobs'&&<Jobs jobs={jobs} admin={admin} reload={load} err={setMsg}/>}
  {tab==='add'&&admin&&<div className="panel modulePanel"><h3>{f.id?'Edit equipment':'Add equipment'}</h3><form className="formGrid" onSubmit={save}>
   {inp('name','Name *',{required:true,placeholder:'Ventilator, ECG machine…'})}{inp('assetTag','Asset tag *',{required:true})}{inp('category','Category')}
   {inp('department','Department',{list:'eqDepts'})}<datalist id="eqDepts">{(x?.departments||[]).map((d:string)=><option key={d} value={d}/>)}</datalist>{inp('location','Location / room')}
   {inp('make','Make')}{inp('model','Model')}{inp('serialNo','Serial no.')}{inp('vendor','Service vendor')}{inp('vendorPhone','Vendor phone')}
   {inp('purchaseDate','Purchase date',{type:'date'})}{inp('purchaseCost','Purchase cost ₹',{type:'number',min:0,step:'0.01'})}{inp('warrantyUntil','Warranty until',{type:'date'})}{inp('amcUntil','AMC / CMC until',{type:'date'})}
   {inp('pmIntervalDays','Maintenance every (days)',{type:'number',min:1})}{inp('lastPmOn','Last maintenance',{type:'date'})}{inp('calibrationIntervalDays','Calibration every (days)',{type:'number',min:1})}{inp('lastCalibratedOn','Last calibration',{type:'date'})}
   <label>Status<select value={f.status} onChange={e=>setF({...f,status:e.target.value})}>{['in_service','under_repair','out_of_service','retired'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
   {inp('notes','Notes')}<button className="primary">{f.id?'Save changes':'Add equipment'}</button>{f.id&&<button type="button" onClick={()=>setF(blank)}>New item instead</button>}</form></div>}
  <AutoMsg msg={msg} clear={()=>setMsg('')}/>
 </ModuleShell>}

function Jobs({jobs,admin,reload,err}:{jobs:any[];admin:boolean;reload:()=>void;err:(m:string)=>void}){const[done,setDone]=useState<any>(null)
 async function move(j:any,status:string){try{if(status==='cancelled'){const why=prompt('Why cancel this job?');if(why===null)return;await call('/api/equipment/jobs/'+j.id,'PATCH',{status,workDone:why})}else await call('/api/equipment/jobs/'+j.id,'PATCH',{status});reload()}catch(e:any){err(e.message)}}
 async function finish(e:React.FormEvent){e.preventDefault();try{await call('/api/equipment/jobs/'+done.id,'PATCH',{...done,status:'done'});setDone(null);reload()}catch(er:any){err(er.message)}}
 return <div className="panel modulePanel">
  {done&&<form className="formGrid" onSubmit={finish}><b style={{gridColumn:'1/-1'}}>Close {done.job_no}: {done.equipment_name}</b>
   <label>Work done *<input required value={done.workDone} onChange={e=>setDone({...done,workDone:e.target.value})}/></label>
   <label>Done by<input value={done.doneBy} onChange={e=>setDone({...done,doneBy:e.target.value})} placeholder="Engineer or vendor"/></label>
   <label>Date<input type="date" value={done.doneOn} onChange={e=>setDone({...done,doneOn:e.target.value})}/></label>
   <label>Cost ₹<input type="number" min="0" step="0.01" value={done.cost} onChange={e=>setDone({...done,cost:e.target.value})}/></label>
   <label>Add cost to expenses<select value={done.bookExpense?'1':'0'} onChange={e=>setDone({...done,bookExpense:e.target.value==='1'})}><option value="0">No</option><option value="1">Yes</option></select></label>
   {done.bookExpense&&<label>Paid by<select value={done.mode} onChange={e=>setDone({...done,mode:e.target.value})}>{['cash','upi','card','netbanking','cheque','other'].map(m=><option key={m} value={m}>{label(m)}</option>)}</select></label>}
   <button className="primary">Close job</button><button type="button" onClick={()=>setDone(null)}>Back</button></form>}
  <div className="actionRow"><CsvButton name="equipment_jobs" rows={jobs.map(j=>({job:j.job_no,equipment:j.equipment_name,asset_tag:j.asset_tag,kind:j.kind,status:j.status,problem:j.problem||'',reported:j.reported_at,done_on:j.done_on?.slice(0,10)||'',work_done:j.work_done||'',cost:j.cost??''}))}/></div>
  <table className="dataTable"><thead><tr><th>Job</th><th>Equipment</th><th>Type</th><th>Problem / work</th><th>Status</th><th className="num">Cost</th><th></th></tr></thead>
  <tbody>{jobs.map(j=><tr key={j.id}><td>{j.job_no}<br/><small>{dt(j.reported_at)}</small></td><td>{j.equipment_name}<br/><small>{j.asset_tag}{j.department?' · '+j.department:''}</small></td><td>{label(j.kind)}</td>
   <td>{j.problem||'—'}{j.work_done?<><br/><small>Work: {j.work_done}{j.done_by?' ('+j.done_by+')':''}</small></>:null}{j.reported_by_name?<><br/><small className="muted">Reported by {j.reported_by_name}</small></>:null}</td>
   <td><span className={'pill'+(j.status==='done'?' okPill':['open','in_progress'].includes(j.status)?' warnPill':'')}>{label(j.status)}</span>{j.done_on?<><br/><small>{dOnly(j.done_on)}</small></>:null}</td><td className="num">{j.cost!=null?inr(j.cost):'—'}</td>
   <td>{admin&&['open','in_progress'].includes(j.status)&&<>{j.status==='open'&&<button onClick={()=>move(j,'in_progress')}>Start</button>}<button onClick={()=>setDone({id:j.id,job_no:j.job_no,equipment_name:j.equipment_name,workDone:'',doneBy:'',doneOn:'',cost:'',bookExpense:false,mode:'other'})}>Close</button><button onClick={()=>move(j,'cancelled')}>Cancel</button></>}</td></tr>)}</tbody></table>
  {!jobs.length&&<p className="emptyState">No maintenance or repair jobs yet.</p>}</div>}
