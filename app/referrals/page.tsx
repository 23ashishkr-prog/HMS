'use client'
import {useEffect,useState} from 'react'
import ModuleShell from '@/components/ModuleShell';import AutoMsg from '@/components/AutoMsg'
import {call,inr,me as whoAmI} from '@/lib/client'
import {Bars,CsvButton,Kpis,PeriodBar,Period,TabBar,label,dOnly,presetPeriod,useTab} from '@/components/OpsKit'
const TABS=[['list','Referrals'],['referrers','Referring doctors'],['summary','Summary']] as const
const qp=(p:Period)=>`from=${p.from}&to=${p.to}`
export default function Referrals(){
 const[tab,go]=useTab(TABS.map(t=>t[0])),[p,setP]=useState<Period>(presetPeriod('month')),[msg,setMsg]=useState(''),[role,setRole]=useState(''),[refs,setRefs]=useState<any[]>([])
 const loadRefs=()=>call('/api/referrals/referrers?all=1').then(x=>setRefs(x.referrers)).catch(e=>setMsg(e.message))
 useEffect(()=>{whoAmI().then((m:any)=>setRole(m?.role||'')).catch(()=>{});loadRefs()},[])
 return <ModuleShell title="Referrals" eyebrow="Front office" description="Patients referred to you, patients you refer out, and who sends you patients.">
  <TabBar tabs={TABS} tab={tab} go={go}/>
  {tab==='list'&&<List p={p} setP={setP} refs={refs.filter(r=>r.active)} err={setMsg}/>}
  {tab==='referrers'&&<Referrers refs={refs} reload={loadRefs} err={setMsg} canEdit={['admin','reception'].includes(role)}/>}
  {tab==='summary'&&<><PeriodBar value={p} onChange={setP}/><Summary p={p} err={setMsg}/></>}
  <AutoMsg msg={msg} clear={()=>setMsg('')}/>
 </ModuleShell>}

const blank={direction:'in',patientId:'',referrerId:'',referredOn:'',toName:'',toSpecialty:'',toFacility:'',reason:'',notes:''}
function List({p,setP,refs,err}:{p:Period;setP:(p:Period)=>void;refs:any[];err:(m:string)=>void}){
 const[x,setX]=useState<any>(null),[f,setF]=useState<any>(blank),[pq,setPq]=useState(''),[pts,setPts]=useState<any[]>([]),[dir,setDir]=useState('')
 const load=()=>call(`/api/referrals?${qp(p)}${dir?'&direction='+dir:''}`).then(setX).catch(e=>err(e.message));useEffect(()=>{load()},[p.from,p.to,dir])
 const find=()=>call('/api/patients?q='+encodeURIComponent(pq)).then(r=>{setPts(r.patients||[]);if(r.patients?.length===1)setF((f:any)=>({...f,patientId:r.patients[0].id}))}).catch(e=>err(e.message))
 const inp=(k:string,l:string,o:any={})=><label>{l}<input value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})} {...o}/></label>
 async function save(e:React.FormEvent){e.preventDefault();try{await call('/api/referrals','POST',f);setF({...blank,direction:f.direction});setPts([]);setPq('');load()}catch(er:any){err(er.message)}}
 async function status(id:string,s:string){try{await call('/api/referrals/'+id,'PATCH',{status:s});load()}catch(er:any){err(er.message)}}
 return <>
  <div className="panel modulePanel"><h3>Record a referral</h3>
   <div className="actionRow"><button type="button" className={f.direction==='in'?'chip on':'chip'} onClick={()=>setF({...f,direction:'in'})}>Referred to us</button><button type="button" className={f.direction==='out'?'chip on':'chip'} onClick={()=>setF({...f,direction:'out'})}>We referred out</button></div>
   <div className="actionRow"><input value={pq} onChange={e=>setPq(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();find()}}} placeholder="Find patient by name, UHID or phone"/><button type="button" onClick={find}>Find</button></div>
   <form className="formGrid" onSubmit={save}>
    <label>Patient *<select required value={f.patientId} onChange={e=>setF({...f,patientId:e.target.value})}><option value="">Choose…</option>{pts.map(p=><option key={p.id} value={p.id}>{p.full_name} · {p.uhid}</option>)}</select></label>
    {f.direction==='in'?<label>Referred by *<select required value={f.referrerId} onChange={e=>setF({...f,referrerId:e.target.value})}><option value="">Choose…</option>{refs.map(r=><option key={r.id} value={r.id}>{r.name}{r.organisation?' · '+r.organisation:''}</option>)}</select></label>
     :<>{inp('toName','Referred to (doctor) *',{required:true})}{inp('toSpecialty','Specialty')}{inp('toFacility','Hospital / clinic')}</>}
    {inp('referredOn','Date',{type:'date'})}{inp('reason','Reason')}{inp('notes','Notes')}
    <button className="primary">Save referral</button></form>
   {f.direction==='in'&&!refs.length&&<p><small className="muted">Add referring doctors in the “Referring doctors” tab first.</small></p>}</div>
  <PeriodBar value={p} onChange={setP} extra={<select value={dir} onChange={e=>setDir(e.target.value)}><option value="">In and out</option><option value="in">Referred to us</option><option value="out">Referred out</option></select>}/>
  {x&&<div className="panel modulePanel"><div className="actionRow"><CsvButton name={`referrals_${p.from}_${p.to}`} rows={x.referrals.map((r:any)=>({date:r.referred_on?.slice(0,10),direction:r.direction,patient:r.full_name,uhid:r.uhid,referred_by:r.referrer_name||'',referred_to:r.to_name||'',specialty:r.to_specialty||'',reason:r.reason||'',status:r.status}))}/></div>
   <table className="dataTable"><thead><tr><th>Date</th><th>Patient</th><th>Direction</th><th>From / to</th><th>Reason</th><th>Status</th><th></th></tr></thead>
   <tbody>{x.referrals.map((r:any)=><tr key={r.id}><td>{dOnly(r.referred_on)}</td><td>{r.full_name}<br/><small>{r.uhid}</small></td><td>{r.direction==='in'?'Referred to us':'Referred out'}</td>
    <td>{r.direction==='in'?<>{r.referrer_name}<br/><small>{label(r.referrer_kind)}</small></>:<>{r.to_name}<br/><small>{[r.to_specialty,r.to_facility].filter(Boolean).join(' · ')}</small></>}</td>
    <td>{r.reason||'—'}</td><td><span className="pill">{label(r.status)}</span></td>
    <td>{r.status==='open'&&<button onClick={()=>status(r.id,'seen')}>Mark seen</button>}{r.status!=='closed'&&<button onClick={()=>status(r.id,'closed')}>Close</button>}</td></tr>)}</tbody></table>
   {!x.referrals.length&&<p className="emptyState">No referrals in this period.</p>}</div>}
 </>}

const rblank={id:'',name:'',kind:'doctor',specialty:'',organisation:'',phone:'',email:'',city:'',active:true}
function Referrers({refs,reload,err,canEdit}:{refs:any[];reload:()=>void;err:(m:string)=>void;canEdit:boolean}){const[f,setF]=useState<any>(rblank)
 const inp=(k:string,l:string,o:any={})=><label>{l}<input value={f[k]??''} onChange={e=>setF({...f,[k]:e.target.value})} {...o}/></label>
 async function save(e:React.FormEvent){e.preventDefault();try{const b={...f};if(!b.id)delete b.id;await call('/api/referrals/referrers','POST',b);setF(rblank);reload()}catch(er:any){err(er.message)}}
 return <>
  {canEdit&&<div className="panel modulePanel"><h3>{f.id?'Edit referrer':'Add referrer'}</h3><form className="formGrid" onSubmit={save}>
   {inp('name','Name *',{required:true})}
   <label>Type<select value={f.kind} onChange={e=>setF({...f,kind:e.target.value})}>{['doctor','clinic','hospital','lab','camp','other'].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
   {inp('specialty','Specialty')}{inp('organisation','Clinic / hospital')}{inp('phone','Phone',{inputMode:'numeric'})}{inp('email','Email',{type:'email'})}{inp('city','City')}
   {f.id&&<label>Active<select value={f.active?'1':'0'} onChange={e=>setF({...f,active:e.target.value==='1'})}><option value="1">Active</option><option value="0">Inactive</option></select></label>}
   <button className="primary">{f.id?'Save changes':'Add referrer'}</button>{f.id&&<button type="button" onClick={()=>setF(rblank)}>Cancel</button>}</form></div>}
  <div className="panel modulePanel"><table className="dataTable"><thead><tr><th>Name</th><th>Type</th><th>Clinic / hospital</th><th>Phone</th><th className="num">Referrals</th><th>Last</th><th></th></tr></thead>
   <tbody>{refs.map(r=><tr key={r.id} className={r.active?'':'cancelled'}><td>{r.name}{r.specialty?<><br/><small>{r.specialty}</small></>:null}</td><td>{label(r.kind)}</td><td>{r.organisation||'—'}{r.city?<><br/><small>{r.city}</small></>:null}</td><td>{r.phone||'—'}</td><td className="num">{r.referrals}</td><td>{dOnly(r.last_referral)}</td>
    <td>{canEdit&&<button onClick={()=>setF({...rblank,...Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v??'']))})}>Edit</button>}</td></tr>)}</tbody></table>
   {!refs.length&&<p className="emptyState">No referring doctors yet.</p>}</div>
 </>}

function Summary({p,err}:{p:Period;err:(m:string)=>void}){const[x,setX]=useState<any>(null)
 useEffect(()=>{setX(null);call(`/api/referrals/summary?${qp(p)}`).then(setX).catch(e=>err(e.message))},[p.from,p.to])
 if(!x)return <div className="panel modulePanel"><p className="muted">Loading…</p></div>
 return <>
  <Kpis items={[['Referred to us',x.totals.in],['Referred out',x.totals.out],['Billed to referred patients',inr(x.totals.billed)]]}/>
  <div className="opsGrid">
   <div className="panel modulePanel"><h3>Top referrers</h3><Bars rows={x.byReferrer.slice(0,10).map((r:any)=>({label:r.name,value:r.referrals}))}/></div>
   <div className="panel modulePanel"><h3>Referred out, by specialty</h3><Bars rows={x.outgoing.map((r:any)=>({label:r.specialty,value:r.referrals}))}/></div>
  </div>
  <div className="panel modulePanel"><div className="actionRow"><CsvButton name={`referrers_${p.from}_${p.to}`} rows={x.byReferrer.map((r:any)=>({referrer:r.name,type:r.kind,organisation:r.organisation||'',referrals:r.referrals,patients:r.patients,billed:r.billed}))}/></div>
   <table className="dataTable"><thead><tr><th>Referrer</th><th>Type</th><th className="num">Referrals</th><th className="num">Patients</th><th className="num">Billed to these patients</th></tr></thead>
   <tbody>{x.byReferrer.map((r:any)=><tr key={r.id}><td>{r.name}{r.organisation?<><br/><small>{r.organisation}</small></>:null}</td><td>{label(r.kind)}</td><td className="num">{r.referrals}</td><td className="num">{r.patients}</td><td className="num">{inr(r.billed)}</td></tr>)}</tbody></table>
   {!x.byReferrer.length&&<p className="emptyState">No incoming referrals in this period.</p>}
   <p><small className="muted">Billed is the net amount on bills raised for each referred patient on or after the referral date.</small></p></div>
 </>}
