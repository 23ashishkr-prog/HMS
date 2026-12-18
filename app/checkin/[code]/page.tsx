'use client'
/** Patient-facing page behind the reception QR: one short form to register (or be recognised by mobile) and get a token. */
import {use,useEffect,useRef,useState} from 'react';import {withBase} from '@/lib/basePath';import {ID_DOCS_IN,ID_DOCS_WORLD} from '@/lib/iddocs'
/** A phone photo, shrunk to at most 1600 px as JPEG so it uploads fast on mobile data. */
async function shrink(file:File):Promise<string>{const url=URL.createObjectURL(file);try{const img=await new Promise<HTMLImageElement>((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=url})
 const k=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d')!.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',0.85)}finally{URL.revokeObjectURL(url)}}
/** The Aadhaar QR (back of the card) read on the phone, when the browser can. */
async function qrIn(file:File):Promise<string|null>{const W:any=window;if(!W.BarcodeDetector)return null;try{const r=await new W.BarcodeDetector({formats:['qr_code']}).detect(await createImageBitmap(file));return r[0]?.rawValue||null}catch{return null}}
const REASONS=['Fever','Cough / cold','Pain','Stomach upset','Follow-up','Check-up']
const post=async(b:any)=>{const r=await fetch(withBase('/api/public/register'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});const j=await r.json().catch(()=>({error:'Something went wrong. Please go to reception.'}));if(!r.ok)throw new Error(j.error||'Something went wrong. Please go to reception.');return j}
export default function Page({params}:{params:Promise<{code:string}>}){const {code}=use(params)
 const[k,setK]=useState(''),[info,setInfo]=useState<any>(null),[err,setErr]=useState(''),[res,setRes]=useState<any>(null),[busy,setBusy]=useState(false)
 const[mobile,setMobile]=useState(''),[found,setFound]=useState<any[]|null>(null),[who,setWho]=useState<string>('new'),[looking,setLooking]=useState(false)
 const[f,setF]=useState<any>({name:'',gender:'',age:'',dob:'',reason:'',allergy:'',allergies:'',doctorId:'any',address:'',city:'',state:'',pincode:''}),[useDob,setUseDob]=useState(false);const looked=useRef('')
 const set=(p:any)=>setF((x:any)=>({...x,...p}))
 // ID card: type, the photos taken so far (front / back / one page with both), and what the reader found.
 const[idType,setIdType]=useState(''),[shots,setShots]=useState<{front?:string;back?:string}>({}),[scan,setScan]=useState<{busy?:string;msg?:string;err?:string;last4?:string;type?:string}>({})
 const fileFor=useRef<'front'|'back'>('front'),picker=useRef<HTMLInputElement>(null)
 const india=(info?.country||'IN')==='IN',docs=india?ID_DOCS_IN:ID_DOCS_WORLD
 const take=(side:'front'|'back')=>{fileFor.current=side;picker.current?.click()}
 const fill=(r:any)=>{const age=r.ageYears!=null&&!r.dob?String(r.ageYears):undefined;setF((x:any)=>({...x,...(r.fullName?{name:r.fullName}:{}),...(r.gender?{gender:r.gender}:{}),...(age?{age}:{}),...(r.dob?{dob:r.dob}:{}),...(r.address?{address:r.address}:{}),...(r.city?{city:r.city}:{}),...(r.state?{state:r.state}:{}),...(r.pincode?{pincode:r.pincode}:{})}));if(r.dob)setUseDob(true)
  setScan({msg:`Filled from your ${r.docName||'ID'}${r.idLast4?' ••••'+r.idLast4:''}${r.language&&!/^english$/i.test(r.language)?` (translated from ${r.language})`:''}. Please check the details.`,last4:r.idLast4||scan.last4,type:r.docType||idType})}
 async function shot(e:React.ChangeEvent<HTMLInputElement>){const file=e.target.files?.[0];e.target.value='';if(!file)return;const side=fileFor.current
  setScan(x=>({...x,busy:side==='front'?'Reading the front…':'Reading the back…',err:''}))
  try{const qr=await qrIn(file);if(qr){fill(await post({step:'idscan',h:code,k,mobile:digits,qr}));setScan(x=>({...x,busy:''}));return}
   const img=await shrink(file);const next={...shots,[side]:img};setShots(next)
   fill(await post({step:'idscan',h:code,k,mobile:digits,docType:idType,images:[next.front,next.back].filter(Boolean)}))}
  catch(x:any){setScan(s=>({...s,err:x.message}))}finally{setScan(s=>({...s,busy:''}))}}
 useEffect(()=>{const key=new URLSearchParams(location.search).get('k')||'';setK(key);fetch(withBase(`/api/public/checkin?h=${encodeURIComponent(code)}&k=${encodeURIComponent(key)}`)).then(r=>r.json()).then(j=>j.error?setErr(j.error):setInfo(j)).catch(()=>setErr('Could not load. Please go to reception.'))},[code])
 const digits=mobile.replace(/\D/g,'').replace(/^(91|0)(?=\d{10}$)/,'')
 useEffect(()=>{if(digits.length!==10||!k){setFound(null);looked.current='';return}if(looked.current===digits)return;looked.current=digits;setLooking(true);setErr('')
  post({step:'lookup',h:code,k,mobile:digits}).then(j=>{setFound(j.patients);setWho(j.patients.length===1?j.patients[0].id:j.patients.length?'':'new')}).catch(e=>{setErr(e.message);looked.current=''}).finally(()=>setLooking(false))},[digits,k,code])
 const isNew=who==='new',chosen=found?.find(p=>p.id===who)
 const avail=(info?.doctors||[]).filter((d:any)=>d.available)
 async function go(e:any){e.preventDefault();setErr('');if(!isNew&&!chosen){setErr('Choose who is visiting.');return}if(isNew&&!f.gender){setErr('Choose gender.');return}if(f.allergy===''){setErr('Tell us about allergies (No or Yes).');return}
  setBusy(true);try{setRes(await post({h:code,k,mobile:digits,patientId:isNew?undefined:who,address:f.address,city:f.city,state:f.state,pincode:f.pincode,idType:scan.type||idType,idLast4:scan.last4,name:f.name,gender:f.gender,age:useDob?'':f.age,dob:useDob?f.dob:'',reason:f.reason,allergies:f.allergy==='yes'?f.allergies:'',doctorId:f.doctorId}))}catch(x:any){setErr(x.message)}finally{setBusy(false)}}
 const addReason=(r:string)=>set({reason:f.reason.toLowerCase().includes(r.toLowerCase())?f.reason:(f.reason?f.reason.replace(/[,\s]+$/,'')+', ':'')+r})
 return <main className="selfci qreg"><div className="card pad"><h1>{info?.hospital||'Welcome'}</h1>
  {res?.token?<div className="tokenBig" role="status"><small>{res.already?'You already have a token today':'You are registered'} · {res.firstName}</small><b>Token {res.token}</b><p>{res.doctor}{res.ahead!=null?` · ${res.ahead} ahead of you`:''}</p><p><small>Please take a seat. The nurse will call your token for vitals.{res.uhid?` Your ID: ${res.uhid}.`:''}</small></p></div>
  :info&&<form onSubmit={go} className="qform" noValidate>
   <label>Mobile number<input inputMode="numeric" autoComplete="tel" autoFocus required maxLength={14} placeholder="10-digit mobile" value={mobile} onChange={e=>setMobile(e.target.value)}/></label>
   {looking&&<p className="muted"><small>Checking…</small></p>}
   {found&&<>
    {found.length>0&&<fieldset className="qwho"><legend>Who is visiting?</legend>{found.map(p=><button type="button" key={p.id} className={'chip'+(who===p.id?' on':'')} aria-pressed={who===p.id} onClick={()=>setWho(p.id)}>{p.name}{p.age!=null?` · ${p.age} y`:''}</button>)}<button type="button" className={'chip'+(isNew?' on':'')} aria-pressed={isNew} onClick={()=>setWho('new')}>Someone else</button></fieldset>}
    {isNew&&<>
     <div className="idbox"><span className="qlbl">Fill from your ID card <small className="muted">(optional)</small></span>
      <select aria-label="ID document" value={idType} onChange={e=>setIdType(e.target.value)}><option value="">Choose document…</option>{docs.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
      {idType&&<><div className="qrow"><button type="button" className="ghost" disabled={!!scan.busy} onClick={()=>take('front')}>📷 {shots.front?'Retake front':'Front photo'}</button><button type="button" className="ghost" disabled={!!scan.busy} onClick={()=>take('back')}>📷 {shots.back?'Retake back':'Back photo'}</button></div>
       <small className="muted">{idType==='aadhaar'?'Front fills name, birth date and gender; back fills the address. A single photo of a printed page with both sides works too.':'Take the side with your photo; add the back if it has your address.'}</small></>}
      <input ref={picker} type="file" accept="image/*" capture="environment" hidden onChange={shot}/>
      {scan.busy&&<p className="muted" role="status"><small>{scan.busy}</small></p>}
      {scan.msg&&!scan.busy&&<p className="okNote" role="status"><small>✓ {scan.msg}</small></p>}
      {scan.err&&<p className="muted" role="alert"><small>{scan.err}</small></p>}</div>
     <label>Full name<input required autoComplete="name" value={f.name} onChange={e=>set({name:e.target.value})}/></label>
     <div className="qrow qga"><div><span className="qlbl">Gender</span><div className="seg" role="group" aria-label="Gender">{['Male','Female','Other'].map(g=><button type="button" key={g} className={f.gender===g?'on':''} aria-pressed={f.gender===g} onClick={()=>set({gender:g})}>{g}</button>)}</div></div>
      {useDob?<label>Date of birth<input type="date" value={f.dob} onChange={e=>set({dob:e.target.value})}/></label>:<label>Age (years)<input inputMode="numeric" maxLength={3} value={f.age} onChange={e=>set({age:e.target.value.replace(/\D/g,'')})}/></label>}</div>
     <button type="button" className="linkBtn" onClick={()=>setUseDob(!useDob)}>{useDob?'Enter age instead':'Enter date of birth instead'}</button>
     <label><span>Address <small className="muted">(optional)</small></span><textarea rows={2} maxLength={200} autoComplete="street-address" value={f.address} onChange={e=>set({address:e.target.value})}/></label>
     <div className="qrow qpair"><label>{india?'City / district':'City'}<input maxLength={60} autoComplete="address-level2" value={f.city} onChange={e=>set({city:e.target.value})}/></label><label>{india?'PIN code':'Postal code'}<input inputMode={india?'numeric':'text'} maxLength={10} autoComplete="postal-code" value={f.pincode} onChange={e=>set({pincode:e.target.value})}/></label></div></>}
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
