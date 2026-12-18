'use client'
import {useEffect,useState} from 'react'
import ModuleShell from '@/components/ModuleShell';import AutoMsg from '@/components/AutoMsg'
import {call,dt,me as whoAmI} from '@/lib/client'
import {Kpis,TabBar,label,dOnly,useTab} from '@/components/OpsKit'
const TABS=[['housekeeping','Housekeeping'],['diet','Diet'],['laundry','Laundry'],['cssd','CSSD']] as const
const post=(b:any)=>call('/api/support','POST',b)
export default function Support(){const[tab,go]=useTab(TABS.map(t=>t[0])),[msg,setMsg]=useState(''),[role,setRole]=useState('')
 useEffect(()=>{whoAmI().then((m:any)=>setRole(m?.role||'')).catch(()=>{})},[])
 return <ModuleShell title="Support services" eyebrow="Clinical" description="Housekeeping, patient diet, laundry and sterile instrument sets (CSSD).">
  <TabBar tabs={TABS} tab={tab} go={go}/>
  {tab==='housekeeping'&&<Housekeeping err={setMsg}/>}
  {tab==='diet'&&<Diet err={setMsg} canEdit={['admin','nurse','doctor'].includes(role)}/>}
  {tab==='laundry'&&<Laundry err={setMsg} allowed={role!=='doctor'}/>}
  {tab==='cssd'&&<Cssd err={setMsg} canEdit={['admin','nurse'].includes(role)} allowed={role!=='reception'}/>}
  <AutoMsg msg={msg} clear={()=>setMsg('')}/>
 </ModuleShell>}

function Housekeeping({err}:{err:(m:string)=>void}){const[x,setX]=useState<any[]>([]),[beds,setBeds]=useState<any[]>([]),[f,setF]=useState<any>({area:'',bedId:'',kind:'routine',priority:'normal',assignedTo:'',notes:''})
 const load=()=>call('/api/support?section=housekeeping').then(r=>setX(r.tasks)).catch(e=>err(e.message))
 useEffect(()=>{load();call('/api/ipd/beds').then(r=>setBeds(r.beds||[])).catch(()=>{})},[])
 async function add(e:React.FormEvent){e.preventDefault();try{await post({section:'housekeeping',action:'add',...f});setF({...f,area:'',bedId:'',notes:''});load()}catch(er:any){err(er.message)}}
 async function upd(id:string,b:any){try{await post({section:'housekeeping',action:'update',id,...b});load()}catch(er:any){err(er.message)}}
 const open=x.filter(t=>t.status!=='done')
 return <>
  <Kpis items={[['Open tasks',open.length],['Urgent',open.filter(t=>t.priority==='urgent').length],['Beds to clean after discharge',open.filter(t=>t.kind==='discharge').length]]}/>
  <div className="panel modulePanel"><h3>New task</h3><form className="formGrid" onSubmit={add}>
   {beds.length>0&&<label>Bed<select value={f.bedId} onChange={e=>setF({...f,bedId:e.target.value})}><option value="">Not a bed</option>{beds.map((b:any)=><option key={b.id} value={b.id}>{b.ward} · {b.bed_no}</option>)}</select></label>}
   <label>Area{f.bedId?'':' *'}<input required={!f.bedId} value={f.area} onChange={e=>setF({...f,area:e.target.value})} placeholder="OT 1, OPD waiting area…"/></label>
   <label>Type<select value={f.kind} onChange={e=>setF({...f,kind:e.target.value})}>{['routine','discharge','spill','deep','other'].map(k=><option key={k} value={k}>{k==='discharge'?'Discharge cleaning':k==='deep'?'Deep cleaning':label(k)}</option>)}</select></label>
   <label>Priority<select value={f.priority} onChange={e=>setF({...f,priority:e.target.value})}><option value="normal">Normal</option><option value="urgent">Urgent</option></select></label>
   <label>Assigned to<input value={f.assignedTo} onChange={e=>setF({...f,assignedTo:e.target.value})}/></label>
   <label>Notes<input value={f.notes} onChange={e=>setF({...f,notes:e.target.value})}/></label>
   <button className="primary">Add task</button></form></div>
  <div className="panel modulePanel"><table className="dataTable"><thead><tr><th>Area</th><th>Type</th><th>Assigned to</th><th>Raised</th><th>Status</th><th></th></tr></thead>
   <tbody>{x.map(t=><tr key={t.id}><td><b>{t.area}</b>{t.notes?<><br/><small>{t.notes}</small></>:null}</td><td>{t.kind==='discharge'?'Discharge cleaning':label(t.kind)}{t.priority==='urgent'&&<><br/><span className="pill warnPill">Urgent</span></>}</td>
    <td>{t.assigned_to||'—'}</td><td>{dt(t.created_at)}</td><td><span className={'pill'+(t.status==='done'?' okPill':'')}>{label(t.status)}</span>{t.done_at?<><br/><small>{dt(t.done_at)}</small></>:null}</td>
    <td>{t.status==='pending'&&<button onClick={()=>upd(t.id,{status:'in_progress'})}>Start</button>}{t.status!=='done'&&<button onClick={()=>upd(t.id,{status:'done'})}>Done</button>}{t.status!=='done'&&<button onClick={()=>{const a=prompt('Assign to');if(a)upd(t.id,{assignedTo:a})}}>Assign</button>}</td></tr>)}</tbody></table>
   {!x.length&&<p className="emptyState">No housekeeping tasks. Discharges add a bed-cleaning task here automatically.</p>}</div>
 </>}

const MEAL:Record<string,string>={early_tea:'Early tea',breakfast:'Breakfast',lunch:'Lunch',evening_snack:'Evening snack',dinner:'Dinner'}
function Diet({err,canEdit}:{err:(m:string)=>void;canEdit:boolean}){const[x,setX]=useState<any>(null),[ed,setEd]=useState<any>(null)
 const load=()=>call('/api/support?section=diet').then(setX).catch(e=>err(e.message));useEffect(()=>{load()},[])
 async function save(e:React.FormEvent){e.preventDefault();try{await post({section:'diet',action:'set',...ed});setEd(null);load()}catch(er:any){err(er.message)}}
 if(!x)return <div className="panel modulePanel"><p className="muted">Loading…</p></div>
 const meals=Object.keys(MEAL).filter(m=>x.kitchen[m])
 return <>
  <div className="panel modulePanel"><h3>Kitchen count</h3>{meals.length?<table className="dataTable"><thead><tr><th>Meal</th><th>Diets</th><th className="num">Trays</th></tr></thead><tbody>
   {meals.map(m=><tr key={m}><td>{MEAL[m]}</td><td>{Object.entries(x.kitchen[m]).map(([d,n])=>`${d} ${n}`).join(' · ')}</td><td className="num">{Object.values(x.kitchen[m]).reduce((s:number,n:any)=>s+n,0)}</td></tr>)}</tbody></table>
   :<p className="emptyState">No diet orders for admitted patients yet.</p>}</div>
  {ed&&<div className="panel modulePanel"><h3>Diet for {ed.name}</h3><form className="formGrid" onSubmit={save}>
   <label>Diet *<input required list="diets" value={ed.diet} onChange={e=>setEd({...ed,diet:e.target.value})}/><datalist id="diets">{x.diets.map((d:string)=><option key={d} value={d}/>)}</datalist></label>
   {ed.diet!=='Nil by mouth'&&<fieldset style={{gridColumn:'1/-1',border:0,padding:0,display:'flex',gap:12,flexWrap:'wrap'}}><legend>Meals</legend>{x.meals.map((m:string)=><label key={m} style={{flexDirection:'row',alignItems:'center'}}><input type="checkbox" checked={ed.meals.includes(m)} onChange={e=>setEd({...ed,meals:e.target.checked?[...ed.meals,m]:ed.meals.filter((y:string)=>y!==m)})}/> {MEAL[m]}</label>)}</fieldset>}
   <label>Instructions<input value={ed.instructions} onChange={e=>setEd({...ed,instructions:e.target.value})} placeholder="1500 kcal, no sugar…"/></label>
   <button className="primary">Save diet</button><button type="button" onClick={()=>setEd(null)}>Cancel</button></form></div>}
  <div className="panel modulePanel"><table className="dataTable"><thead><tr><th>Bed</th><th>Patient</th><th>Diet</th><th>Meals</th><th>Instructions</th><th></th></tr></thead>
   <tbody>{x.patients.map((p:any)=><tr key={p.admission_id}><td>{p.ward} · {p.bed_no}</td><td>{p.full_name}<br/><small>{p.uhid}</small>{p.allergies?<><br/><span className="pill warnPill">Allergy: {p.allergies}</span></>:null}</td>
    <td>{p.diet?<b>{p.diet}</b>:<span className="pill warnPill">Not set</span>}{p.diet_since?<><br/><small>since {dt(p.diet_since)}</small></>:null}</td><td>{(p.meals||[]).map((m:string)=>MEAL[m]||m).join(', ')||'—'}</td><td>{p.instructions||'—'}</td>
    <td>{canEdit&&<button onClick={()=>setEd({admissionId:p.admission_id,name:p.full_name,diet:p.diet||'Normal',meals:p.meals?.length?p.meals:['breakfast','lunch','dinner'],instructions:p.instructions||''})}>{p.diet?'Change':'Set diet'}</button>}</td></tr>)}</tbody></table>
   {!x.patients.length&&<p className="emptyState">No patients are admitted.</p>}<p><small className="muted">A diet stops automatically when the patient is discharged.</small></p></div>
 </>}

const ITEMS=['Bedsheet','Pillow cover','Blanket','Patient gown','Towel','OT gown','OT drape','Curtain','Scrubs']
function Laundry({err,allowed}:{err:(m:string)=>void;allowed:boolean}){const[x,setX]=useState<any[]>([]),[dept,setDept]=useState(''),[qty,setQty]=useState<Record<string,string>>({}),[extra,setExtra]=useState(''),[rx,setRx]=useState<any>(null)
 const load=()=>call('/api/support?section=laundry').then(r=>setX(r.batches)).catch(e=>err(e.message));useEffect(()=>{if(allowed)load()},[allowed])
 if(!allowed)return <p className="emptyState">Laundry is handled by the nursing and front office teams.</p>
 const names=[...ITEMS,...extra.split(',').map(s=>s.trim()).filter(Boolean)]
 async function send(e:React.FormEvent){e.preventDefault();try{await post({section:'laundry',action:'send',department:dept,items:names.map(item=>({item,qty:Number(qty[item]||0)})).filter(l=>l.qty>0)});setQty({});setExtra('');load()}catch(er:any){err(er.message)}}
 async function receive(e:React.FormEvent){e.preventDefault();try{await post({section:'laundry',action:'receive',id:rx.id,items:Object.entries(rx.got).map(([item,q])=>({item,qty:Number(q||0)}))});setRx(null);load()}catch(er:any){err(er.message)}}
 const count=(a:any[])=>(a||[]).reduce((s,l)=>s+l.qty,0)
 return <>
  <div className="panel modulePanel"><h3>Send to laundry</h3><form onSubmit={send}><div className="formGrid">
   <label>Ward / department *<input required value={dept} onChange={e=>setDept(e.target.value)}/></label>
   {names.map(n=><label key={n}>{n}<input type="number" min="0" step="1" value={qty[n]||''} onChange={e=>setQty({...qty,[n]:e.target.value})}/></label>)}
   <label>Other items (comma separated)<input value={extra} onChange={e=>setExtra(e.target.value)}/></label></div>
   <button className="primary">Send batch</button></form></div>
  {rx&&<div className="panel modulePanel"><h3>Received back: {rx.batch_no}</h3><form onSubmit={receive}><div className="formGrid">
   {rx.items.map((l:any)=><label key={l.item}>{l.item} (sent {l.qty})<input type="number" min="0" step="1" value={rx.got[l.item]} onChange={e=>setRx({...rx,got:{...rx.got,[l.item]:e.target.value}})}/></label>)}</div>
   <button className="primary">Save count</button><button type="button" onClick={()=>setRx(null)}>Cancel</button></form></div>}
  <div className="panel modulePanel"><table className="dataTable"><thead><tr><th>Batch</th><th>From</th><th>Sent</th><th>Items</th><th>Status</th><th></th></tr></thead>
   <tbody>{x.map(b=>{const short=b.returned_items?b.items.map((l:any)=>({item:l.item,miss:l.qty-(b.returned_items.find((r:any)=>r.item===l.item)?.qty||0)})).filter((m:any)=>m.miss>0):[]
    return <tr key={b.id}><td>{b.batch_no}</td><td>{b.department}</td><td>{dt(b.sent_at)}<br/><small>{b.sent_by_name}</small></td><td>{b.items.map((l:any)=>`${l.item} ${l.qty}`).join(', ')}<br/><small>{count(b.items)} pieces</small></td>
    <td><span className={'pill'+(b.status==='returned'?' okPill':b.status==='partial'?' warnPill':'')}>{b.status==='sent'?'At laundry':label(b.status)}</span>{short.length?<><br/><small>Short: {short.map((m:any)=>`${m.item} ${m.miss}`).join(', ')}</small></>:null}</td>
    <td>{b.status!=='returned'&&<button onClick={()=>setRx({...b,got:Object.fromEntries(b.items.map((l:any)=>[l.item,String(b.returned_items?.find((r:any)=>r.item===l.item)?.qty??l.qty)]))})}>Receive</button>}</td></tr>})}</tbody></table>
   {!x.length&&<p className="emptyState">No laundry batches yet.</p>}</div>
 </>}

function Cssd({err,canEdit,allowed}:{err:(m:string)=>void;canEdit:boolean;allowed:boolean}){const[x,setX]=useState<any>(null),[s,setS]=useState<any>({code:'',name:'',department:'',contents:'',shelfLifeDays:'30'}),[c,setC]=useState<any>({setId:'',method:'steam',loadNo:'',indicatorPassed:'yes'})
 const load=()=>call('/api/support?section=cssd').then(setX).catch(e=>err(e.message));useEffect(()=>{if(allowed)load()},[allowed])
 if(!allowed)return <p className="emptyState">CSSD is handled by the nursing team.</p>
 if(!x)return <div className="panel modulePanel"><p className="muted">Loading…</p></div>
 async function addSet(e:React.FormEvent){e.preventDefault();try{await post({section:'cssd',action:'saveSet',...s});setS({code:'',name:'',department:'',contents:'',shelfLifeDays:'30'});load()}catch(er:any){err(er.message)}}
 async function cycle(e:React.FormEvent){e.preventDefault();try{await post({section:'cssd',action:'sterilize',...c,indicatorPassed:c.indicatorPassed==='yes'});setC({...c,loadNo:''});load()}catch(er:any){err(er.message)}}
 async function act(id:string,action:string){try{const b:any={section:'cssd',action,id};if(action==='issue'){const to=prompt('Issued to (OT, ward…)');if(!to)return;b.issuedTo=to}await post(b);load()}catch(er:any){err(er.message)}}
 const M:Record<string,string>={steam:'Steam autoclave',eto:'ETO',plasma:'Plasma',dry_heat:'Dry heat',chemical:'Chemical'}
 return <>
  <Kpis items={[['Sterile and ready',x.cycles.filter((y:any)=>y.status==='sterile'&&!y.expired).length],['Issued',x.cycles.filter((y:any)=>y.status==='issued').length],['Expired, reprocess',x.cycles.filter((y:any)=>y.expired).length],['Failed loads (14 days)',x.cycles.filter((y:any)=>y.status==='failed').length]]}/>
  {canEdit&&<div className="opsGrid">
   <div className="panel modulePanel"><h3>Record a sterilisation</h3><form className="formGrid" onSubmit={cycle}>
    <label>Set *<select required value={c.setId} onChange={e=>setC({...c,setId:e.target.value})}><option value="">Choose…</option>{x.sets.filter((y:any)=>y.active).map((y:any)=><option key={y.id} value={y.id}>{y.code} · {y.name}</option>)}</select></label>
    <label>Method<select value={c.method} onChange={e=>setC({...c,method:e.target.value})}>{x.methods.map((m:string)=><option key={m} value={m}>{M[m]}</option>)}</select></label>
    <label>Load / cycle no.<input value={c.loadNo} onChange={e=>setC({...c,loadNo:e.target.value})}/></label>
    <label>Indicator passed?<select value={c.indicatorPassed} onChange={e=>setC({...c,indicatorPassed:e.target.value})}><option value="yes">Yes</option><option value="no">No (load failed)</option></select></label>
    <button className="primary">Save</button></form></div>
   <div className="panel modulePanel"><h3>Add instrument set</h3><form className="formGrid" onSubmit={addSet}>
    <label>Code *<input required value={s.code} onChange={e=>setS({...s,code:e.target.value})} placeholder="LAP-01"/></label><label>Name *<input required value={s.name} onChange={e=>setS({...s,name:e.target.value})} placeholder="Laparotomy set"/></label>
    <label>Department<input value={s.department} onChange={e=>setS({...s,department:e.target.value})}/></label><label>Sterile for (days)<input type="number" min="1" max="365" value={s.shelfLifeDays} onChange={e=>setS({...s,shelfLifeDays:e.target.value})}/></label>
    <label>Contents<input value={s.contents} onChange={e=>setS({...s,contents:e.target.value})}/></label><button className="primary">Add set</button></form></div></div>}
  <div className="panel modulePanel"><h3>Cycles</h3><table className="dataTable"><thead><tr><th>Cycle</th><th>Set</th><th>Method</th><th>Sterilised</th><th>Sterile until</th><th>Status</th><th></th></tr></thead>
   <tbody>{x.cycles.map((y:any)=><tr key={y.id}><td>{y.cycle_no}{y.load_no?<><br/><small>Load {y.load_no}</small></>:null}</td><td>{y.set_code}<br/><small>{y.set_name}</small></td><td>{M[y.method]}</td><td>{dt(y.sterilized_at)}</td><td>{dOnly(y.expires_on)}</td>
    <td><span className={'pill'+(y.status==='failed'||y.expired?' warnPill':y.status==='sterile'?' okPill':'')}>{y.expired?'Expired':y.status==='issued'?'Issued to '+y.issued_to:label(y.status)}</span></td>
    <td>{canEdit&&y.status==='sterile'&&!y.expired&&<button onClick={()=>act(y.id,'issue')}>Issue</button>}{canEdit&&y.status==='issued'&&<button onClick={()=>act(y.id,'return')}>Returned used</button>}</td></tr>)}</tbody></table>
   {!x.cycles.length&&<p className="emptyState">No sterilisation cycles yet.</p>}</div>
  <div className="panel modulePanel"><h3>Instrument sets</h3><table className="dataTable"><thead><tr><th>Code</th><th>Name</th><th>Department</th><th>Contents</th><th className="num">Ready</th></tr></thead>
   <tbody>{x.sets.map((y:any)=><tr key={y.id} className={y.active?'':'cancelled'}><td>{y.code}</td><td>{y.name}</td><td>{y.department||'—'}</td><td>{y.contents||'—'}</td><td className="num">{y.ready}</td></tr>)}</tbody></table>
   {!x.sets.length&&<p className="emptyState">No instrument sets yet.</p>}</div>
 </>}
