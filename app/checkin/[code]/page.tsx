'use client'
/** Patient-facing page behind the reception QR: one short form to register (or be recognised by mobile) and get a token. */
import {use,useEffect,useRef,useState} from 'react';import {withBase} from '@/lib/basePath'
const REASONS=['Fever','Cough / cold','Pain','Stomach upset','Follow-up','Check-up']
const post=async(b:any)=>{const r=await fetch(withBase('/api/public/register'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});const j=await r.json().catch(()=>({error:'Something went wrong. Please go to reception.'}));if(!r.ok)throw new Error(j.error||'Something went wrong. Please go to reception.');return j}
export default function Page({params}:{params:Promise<{code:string}>}){const {code}=use(params)
 const[k,setK]=useState(''),[info,setInfo]=useState<any>(null),[err,setErr]=useState(''),[res,setRes]=useState<any>(null),[busy,setBusy]=useState(false)
 const[mobile,setMobile]=useState(''),[found,setFound]=useState<any[]|null>(null),[who,setWho]=useState<string>('new'),[looking,setLooking]=useState(false)
 const[f,setF]=useState<any>({name:'',gender:'',age:'',dob:'',reason:'',allergy:'',allergies:'',doctorId:'any'}),[useDob,setUseDob]=useState(false);const looked=useRef('')
 const set=(p:any)=>setF((x:any)=>({...x,...p}))
 useEffect(()=>{const key=new URLSearchParams(location.search).get('k')||'';setK(key);fetch(withBase(`/api/public/checkin?h=${encodeURIComponent(code)}&k=${encodeURIComponent(key)}`)).then(r=>r.json()).then(j=>j.error?setErr(j.error):setInfo(j)).catch(()=>setErr('Could not load. Please go to reception.'))},[code])
 const digits=mobile.replace(/\D/g,'').replace(/^(91|0)(?=\d{10}$)/,'')
 useEffect(()=>{if(digits.length!==10||!k){setFound(null);looked.current='';return}if(looked.current===digits)return;looked.current=digits;setLooking(true);setErr('')
  post({step:'lookup',h:code,k,mobile:digits}).then(j=>{setFound(j.patients);setWho(j.patients.length===1?j.patients[0].id:j.patients.length?'':'new')}).catch(e=>{setErr(e.message);looked.current=''}).finally(()=>setLooking(false))},[digits,k,code])
 const isNew=who==='new',chosen=found?.find(p=>p.id===who)
 const avail=(info?.doctors||[]).filter((d:any)=>d.available)
 async function go(e:any){e.preventDefault();setErr('');if(!isNew&&!chosen){setErr('Choose who is visiting.');return}if(isNew&&!f.gender){setErr('Choose gender.');return}if(f.allergy===''){setErr('Tell us about allergies (No or Yes).');return}
  setBusy(true);try{setRes(await post({h:code,k,mobile:digits,patientId:isNew?undefined:who,name:f.name,gender:f.gender,age:useDob?'':f.age,dob:useDob?f.dob:'',reason:f.reason,allergies:f.allergy==='yes'?f.allergies:'',doctorId:f.doctorId}))}catch(x:any){setErr(x.message)}finally{setBusy(false)}}
 const addReason=(r:string)=>set({reason:f.reason.toLowerCase().includes(r.toLowerCase())?f.reason:(f.reason?f.reason.replace(/[,\s]+$/,'')+', ':'')+r})
 return <main className="selfci qreg"><div className="card pad"><h1>{info?.hospital||'Welcome'}</h1>
  {res?.token?<div className="tokenBig" role="status"><small>{res.already?'You already have a token today':'You are registered'} · {res.firstName}</small><b>Token {res.token}</b><p>{res.doctor}{res.ahead!=null?` · ${res.ahead} ahead of you`:''}</p><p><small>Please take a seat. The nurse will call your token for vitals.{res.uhid?` Your ID: ${res.uhid}.`:''}</small></p></div>
  :info&&<form onSubmit={go} className="qform" noValidate>
   <label>Mobile number<input inputMode="numeric" autoComplete="tel" autoFocus required maxLength={14} placeholder="10-digit mobile" value={mobile} onChange={e=>setMobile(e.target.value)}/></label>
   {looking&&<p className="muted"><small>Checking…</small></p>}
   {found&&<>
    {found.length>0&&<fieldset className="qwho"><legend>Who is visiting?</legend>{found.map(p=><button type="button" key={p.id} className={'chip'+(who===p.id?' on':'')} aria-pressed={who===p.id} onClick={()=>setWho(p.id)}>{p.name}{p.age!=null?` · ${p.age} y`:''}</button>)}<button type="button" className={'chip'+(isNew?' on':'')} aria-pressed={isNew} onClick={()=>setWho('new')}>Someone else</button></fieldset>}
    {isNew&&<>
     <label>Full name<input required autoComplete="name" value={f.name} onChange={e=>set({name:e.target.value})}/></label>
     <div className="qrow"><div><span className="qlbl">Gender</span><div className="seg" role="group" aria-label="Gender">{['Male','Female','Other'].map(g=><button type="button" key={g} className={f.gender===g?'on':''} aria-pressed={f.gender===g} onClick={()=>set({gender:g})}>{g}</button>)}</div></div>
      {useDob?<label>Date of birth<input type="date" value={f.dob} onChange={e=>set({dob:e.target.value})}/></label>:<label>Age (years)<input inputMode="numeric" maxLength={3} value={f.age} onChange={e=>set({age:e.target.value.replace(/\D/g,'')})}/></label>}</div>
     <button type="button" className="linkBtn" onClick={()=>setUseDob(!useDob)}>{useDob?'Enter age instead':'Enter date of birth instead'}</button></>}
    {(isNew||chosen)&&<>
     <label>Why are you here today?<textarea rows={2} required maxLength={300} placeholder="Symptoms, or reason for visit" value={f.reason} onChange={e=>set({reason:e.target.value})}/></label>
     <div className="chips qchips">{REASONS.map(r=><button type="button" key={r} className="chip" onClick={()=>addReason(r)}>{r}</button>)}</div>
     <div><span className="qlbl">{chosen?.allergiesOnFile?'Any new allergies?':'Any allergies (medicines, food)?'}</span><div className="seg" role="group" aria-label="Allergies"><button type="button" className={f.allergy==='no'?'on':''} aria-pressed={f.allergy==='no'} onClick={()=>set({allergy:'no'})}>No</button><button type="button" className={f.allergy==='yes'?'on':''} aria-pressed={f.allergy==='yes'} onClick={()=>set({allergy:'yes'})}>Yes</button></div></div>
     {f.allergy==='yes'&&<label>Allergic to<input autoFocus maxLength={200} placeholder="e.g. penicillin, peanuts" value={f.allergies} onChange={e=>set({allergies:e.target.value})}/></label>}
     {avail.length>1&&<label>Doctor<select value={f.doctorId} onChange={e=>set({doctorId:e.target.value})}><option value="any">Any available doctor</option>{avail.map((d:any)=><option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label>}
     {avail.length===0&&<p className="muted"><small>No doctor is seeing patients right now. If you have an appointment today you can still continue.</small></p>}
     <button className="primary full" disabled={busy}>{busy?'Please wait…':'Get my token'}</button></>}
   </>}
   {!found&&!looking&&<p className="muted"><small>Enter your mobile number to start. New and returning patients use the same form.</small></p>}
  </form>}
  {err&&<p className="alert" role="alert">{err}</p>}</div></main>}
