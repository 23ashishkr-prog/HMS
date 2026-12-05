'use client'
import {useEffect,useState} from 'react';import ModuleShell from '@/components/ModuleShell';import {call} from '@/lib/client';import {toast} from '@/lib/toast'
/** Management → My leave & timings: every staff member applies for upcoming leave and cancels it before it starts.
 *  Doctors also switch online/offline and edit their upcoming OPD week here, on every plan (Clinic has no Staff roster). */
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];const ORDER=[1,2,3,4,5,6,0]
const TYPE:Record<string,string>={leave:'Leave',casual:'Casual',sick:'Sick',earned:'Earned',comp_off:'Comp off',training:'Training',holiday:'Holiday'}
type S={day:number;start:string;end:string;shift?:string|null;slotMinutes?:number}
const dmy=(d:string)=>new Date(d+'T00:00:00Z').toLocaleDateString('en-IN',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'})
export default function MyLeave(){const[x,setX]=useState<any>(null),[week,setWeek]=useState<S[]>([]),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false)
 const load=()=>call('/api/staff/roster?me=1').then((r:any)=>{setX(r);setWeek(r.shifts);setDirty(false)}).catch(e=>toast(e.message,'err'))
 useEffect(()=>{load()},[])
 const doc=x?.me?.role==='doctor'
 const apply=async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=e.currentTarget,d=Object.fromEntries(new FormData(f)) as any;setBusy(true)
  try{const r:any=await call('/api/staff/roster','POST',{action:'leave',userId:x.me.id,...d});toast(r?.affectedAppointments?`Leave saved. ${r.affectedAppointments} booked appointment(s) fall in it: the front desk should move them.`:'Leave saved');f.reset();load()}catch(er:any){toast(er.message,'err')}finally{setBusy(false)}}
 const cancel=async(id:string)=>{if(!confirm('Cancel this leave?'))return;try{await call('/api/staff/roster','POST',{action:'deleteLeave',leaveId:id});toast('Leave cancelled');load()}catch(er:any){toast(er.message,'err')}}
 const online=async(on:boolean)=>{try{await call('/api/doctors/schedule','POST',{action:'online',online:on});setX({...x,online:on});toast(on?'You are online':'You are offline')}catch(er:any){toast(er.message,'err')}}
 const upd=(i:number,k:keyof S,v:any)=>{setWeek(w=>w.map((s,j)=>j===i?{...s,[k]:v}:s));setDirty(true)}
 const add=(day:number)=>{setWeek(w=>[...w,doc?{day,start:'09:00',end:'13:00',slotMinutes:15}:{day,shift:'General',start:'09:00',end:'17:00'}]);setDirty(true)}
 const del=(i:number)=>{setWeek(w=>w.filter((_,j)=>j!==i));setDirty(true)}
 const save=async()=>{setBusy(true);try{await call('/api/staff/roster','POST',{action:'shifts',userId:x.me.id,shifts:week});toast(doc?'OPD hours saved':'Week saved');load()}catch(er:any){toast(er.message,'err')}finally{setBusy(false)}}
 return <ModuleShell title="My leave & timings" eyebrow="MANAGEMENT" description="Apply for upcoming leave and see your week.">
  {!x?<p>Loading…</p>:<>
  {doc&&<div className="panel modulePanel"><h2>Online for patients</h2><p>While you are online, patients can check in with the QR code and book you. Go offline when you step out.</p>
   <label className="switch"><input type="checkbox" checked={!!x.online} onChange={e=>online(e.target.checked)}/><span/>{x.online?'Online':'Offline'}</label></div>}
  <div className="panel modulePanel"><h2>Apply for leave</h2>
   <form onSubmit={apply} className="formGrid">
    <label>Type<select name="leaveType" defaultValue="leave">{x.leaveTypes.map((t:string)=><option key={t} value={t}>{TYPE[t]||t}</option>)}</select></label>
    <label>From<input name="startDate" type="date" min={x.today} required/></label>
    <label>To<input name="endDate" type="date" min={x.today}/><small>Leave empty for one day.</small></label>
    <label>Reason<input name="reason" maxLength={120} placeholder="Optional. Only you and the admin see it."/></label>
    <div><button className="primary" disabled={busy}>Apply</button></div>
   </form>
   <h3>Upcoming leave</h3>
   {x.leaves.length===0?<p className="muted">No leave booked.</p>:<table className="dataTable"><thead><tr><th>Dates</th><th>Type</th><th>Reason</th><th></th></tr></thead><tbody>
    {x.leaves.map((l:any)=><tr key={l.id}><td>{l.from_date===l.to_date?dmy(l.from_date):`${dmy(l.from_date)} – ${dmy(l.to_date)}`}{l.started&&<span className="pill"> on leave now</span>}</td><td>{TYPE[l.leave_type]||l.leave_type||'Leave'}</td><td>{l.reason||''}</td>
     <td>{!l.started&&<button className="ghost" onClick={()=>cancel(l.id)}>Cancel</button>}</td></tr>)}
   </tbody></table>}
  </div>
  <div className="panel modulePanel"><h2>{doc?'My OPD hours':'My duty week'}</h2><p>{x.weekNote}</p>
   <table className="dataTable"><thead><tr><th>Day</th><th>{doc?'Sessions':'Shifts'}</th>{x.canEditWeek&&<th></th>}</tr></thead><tbody>
    {ORDER.map(d=>{const rows=week.map((s,i)=>({s,i})).filter(r=>r.s.day===d);return <tr key={d}><td><b>{DAYS[d]}</b></td><td>
     {rows.length===0&&<span className="muted">Off</span>}
     {rows.map(({s,i})=>x.canEditWeek?<span key={i} className="row" style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap',marginBottom:4}}>
       <input type="time" value={s.start} onChange={e=>upd(i,'start',e.target.value)} aria-label={DAYS[d]+' start'}/>–<input type="time" value={s.end} onChange={e=>upd(i,'end',e.target.value)} aria-label={DAYS[d]+' end'}/>
       {doc&&<select value={s.slotMinutes||15} onChange={e=>upd(i,'slotMinutes',Number(e.target.value))} aria-label="Slot length">{[5,10,15,20,30,45,60].map(m=><option key={m} value={m}>{m} min slots</option>)}</select>}
       <button className="ghost" onClick={()=>del(i)} aria-label="Remove">✕</button></span>
      :<div key={i}>{s.shift?s.shift+' ':''}{s.start}–{s.end}</div>)}
    </td>{x.canEditWeek&&<td><button className="ghost" onClick={()=>add(d)}>+ Add</button></td>}</tr>})}
   </tbody></table>
   {x.canEditWeek&&<button className="primary" disabled={!dirty||busy} onClick={save}>Save</button>}
  </div></>}
 </ModuleShell>}
