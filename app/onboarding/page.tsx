'use client'
import {useEffect,useState} from 'react';import Link from 'next/link';import {call,formObj} from '@/lib/client';import Logo from '@/components/Logo';import {withBase} from '@/lib/basePath'
import {isContactSalesPlan,trialPlanFromParam} from '@/lib/plans'
import {FxLink,LivePlanPrice,useFx} from '@/components/FxPrice'
import {regionFor} from '@/lib/region'
import {MoneyBack} from '@/components/TermsDocument'
import {BackToGreyNova,PublicLegal} from '@/components/PublicChrome'
import {REFUND_POLICY_URL} from '@/lib/terms'
import EmailCode from '@/components/EmailCode'
const BLURB:Record<string,string>={
 clinic:'Online + token booking · 30-day free trial',
 engage:'Full hospital, AI assistant and WhatsApp · Contact Sales',
 engage_support:'Customer Engagement plus a dedicated support admin · Contact Sales',
}
const FALLBACK=[
 {code:'clinic',name:'Clinic (Basic)',monthly_price_inr:1989,included_support_admins:0},
 {code:'engage',name:'Customer Engagement',monthly_price_inr:49890,included_support_admins:0},
 {code:'engage_support',name:'Customer Engagement + 1 Support Admin',monthly_price_inr:89700,included_support_admins:1},
]
export default function Page(){
 const[plans,setPlans]=useState<any[]>([]),[days,setDays]=useState(30),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[plan,setPlan]=useState('basic'),[done,setDone]=useState<any>(null),[leadOk,setLeadOk]=useState(false),[pending,setPending]=useState<{email:string;password:string;code:string}|null>(null)
 useEffect(()=>{
  const q=new URLSearchParams(window.location.search).get('plan')
  if(isContactSalesPlan(q))setPlan(q==='engage_support'?'engage_support':'engage')
  else setPlan(trialPlanFromParam(q))
  call('/api/onboarding').then(x=>{setPlans(x.plans||[]);setDays(x.trialDays||30)}).catch(e=>setMsg(e.message))
 },[])
 const {quote}=useFx();const[country,setCountry]=useState('')
 // The visitor's country from their IP (editable): sets currency, tax ID, phone code and defaults for the new hospital.
 useEffect(()=>{if(!country&&quote)setCountry(quote.country||(quote.currency==='INR'?'IN':'US'))},[quote,country])
 const R=regionFor(country||'US')
 const list=plans.length?plans:FALLBACK
 const sales=plan==='engage'||plan==='engage_support'
 return (
  <div className="publicShell"><main className="authPage authPremium onbPage">
   <aside className="authSide">
    <div className="authSideIn">
     <BackToGreyNova tone="light"/>
     <div aria-hidden="true">
     <Link className="mkLogo" href="/welcome"><Logo size={36}/> HMS</Link>
     <h2>Your hospital, live in an afternoon.</h2>
     <ul>
      <li>{days}-day free trial on Clinic (Basic) — no card</li>
      <li>Customer Engagement is Contact Sales</li>
      <li>Ready-made services, departments and OPD timings</li>
     </ul>
     </div>
    </div>
   </aside>
   <section className="authCard onbCard">
    <BackToGreyNova/>
    {done?(
     <div className="onbDone">
      <span className="overline">WORKSPACE READY</span>
      <h1>Welcome aboard</h1>
      <p>Your hospital is set up on the <b>{done.plan||plan}</b> plan. Staff sign in with this hospital code:</p>
      <label>Hospital code<input readOnly value={done.code} className="codeOut" onFocus={e=>e.currentTarget.select()} aria-label="Hospital code"/></label>
      <p className="muted">We&apos;ve also e-mailed it to you when e-mail is configured. It is also your UHID prefix.</p>
      <a className="primary full btnLink" href={withBase(done.redirect||'/admin/settings?tab=setup')}>Continue to setup</a>
     </div>
    ):pending?(
     <EmailCode email={pending.email} busy={busy} error={msg} onSubmit={async digits=>{setBusy(true);setMsg('');try{const x=await call('/api/auth/login','POST',{email:pending.email,password:pending.password,code:digits});setDone({code:pending.code,redirect:x.redirect||'/admin/setup',plan})}catch(er:any){setMsg(er.message)}finally{setBusy(false)}}} onResend={async()=>{try{const x=await call('/api/auth/email-code','POST',{email:pending.email,password:pending.password});if(x.skipped){const y=await call('/api/auth/login','POST',{email:pending.email,password:pending.password});setDone({code:pending.code,redirect:y.redirect||'/admin/setup',plan})}return Number(x.resendIn||30)}catch(er:any){setMsg(er.message);throw er}}} onChangeEmail={async next=>{setBusy(true);setMsg('');try{const x=await call('/api/auth/email-code','POST',{email:pending.email,password:pending.password,nextEmail:next});setPending({...pending,email:x.email||next});if(x.skipped){const y=await call('/api/auth/login','POST',{email:x.email||next,password:pending.password});setDone({code:pending.code,redirect:y.redirect||'/admin/setup',plan})}}catch(er:any){setMsg(er.message)}finally{setBusy(false)}}}/>
    ):sales?(
     <>
      <div className="authBrand"><Logo size={36}/><div><b>HMS</b><small>HOSPITAL CLOUD</small></div></div>
      <span className="overline">CONTACT SALES</span>
      <h1>{plan==='engage_support'?'Customer Engagement + 1 Support Admin':'Customer Engagement'}</h1>
      <p className="onbLead">This plan has no self-serve trial. Tell us about your hospital and we will call you. Clinic (Basic) still includes a {days}-day trial.{plan==='engage_support'&&' This plan includes one dedicated support admin.'}</p>
      {leadOk?<p className="banner ok">Thanks. We will contact you on the next working day. <FxLink href="/onboarding?plan=basic">Or start a Basic trial</FxLink>.</p>:
      <form className="authForm" onSubmit={async e=>{e.preventDefault();setBusy(true);setMsg('');try{await call('/api/public/lead','POST',{...formObj(e),source:'onboarding-ai_engage'});setLeadOk(true)}catch(er:any){setMsg(er.message)}finally{setBusy(false)}}}>
       <label>Your name *<input name="name" required autoComplete="name"/></label>
       <label>Hospital name *<input name="hospitalName" required autoComplete="organization"/></label>
       <div className="onb2"><label>Mobile *<input name="phone" required inputMode="tel" autoComplete="tel" placeholder={R.phoneCode+' '+R.phoneHint}/></label><label>Email<input name="email" type="email" autoComplete="email"/></label></div>
       <label>What do you need?<input name="message" placeholder="Beds, departments, timeline"/></label>
       <input className="hp" tabIndex={-1} autoComplete="off" aria-hidden name="website"/>
       <button className="primary full" disabled={busy}>{busy?'Sending…':'Contact sales'}</button>
       {msg&&<div className="authMessage" role="alert">{msg}</div>}
      </form>}
      <div className="authNote"><button type="button" className="ghost" onClick={()=>setPlan('clinic')}>Start a Clinic trial instead</button> · <a href={withBase('/welcome#pricing')}>Pricing</a> · <a href={REFUND_POLICY_URL}>Refund policy</a></div>
     </>
    ):(<>
     <div className="authBrand"><Link href="/welcome"><Logo size={36}/></Link><div><b>HMS</b><small>HOSPITAL CLOUD</small></div></div>
     <span className="overline">{days}-DAY FREE TRIAL</span>
     <h1>Register your hospital</h1>
     <p className="onbLead">Creates your workspace and admin login. Hospital code is generated automatically. Clinic (Basic) includes a {days}-day trial. Both Customer Engagement plans are Contact Sales.</p>
     <form className="authForm" onSubmit={async e=>{e.preventDefault();setBusy(true);setMsg('');const fields=formObj(e);const body={...fields,planCode:plan};try{const x=await call('/api/onboarding','POST',body);if(x.needsEmailVerification)setPending({email:String(fields.adminEmail||'').trim().toLowerCase(),password:String(fields.password||''),code:x.code});else setDone(x)}catch(er:any){setMsg(er.message+(er.data?.pricingPath?' You can compare plans and buy from the pricing page.':''))}finally{setBusy(false)}}}>
      <label>Hospital name *<input name="hospitalName" required autoComplete="organization" placeholder="e.g. Sunrise Multispeciality Hospital"/></label>
      <input type="hidden" name="country" value={country||R.country}/>
      <div className="onb2"><label>Phone<input name="phone" inputMode="tel" autoComplete="tel" placeholder={(R.phoneCode+' '+R.phoneHint).trim()}/></label><label>{R.taxId}<input name="gstin" autoCapitalize="characters" placeholder={R.taxIdHint}/></label></div>
      <label>Address<input name="address" autoComplete="street-address"/></label>
      <fieldset className="planPick"><legend>Choose a plan</legend><MoneyBack/>
       {list.map(p=><label key={p.code} className={'planOpt'+(plan===p.code?' on':'')}>
        <input type="radio" name="plan" value={p.code} checked={plan===p.code} onChange={()=>setPlan(p.code)}/>
        <span><b>{p.name}</b><small>{BLURB[p.code]||''}</small>{Number(p.included_support_admins)>0&&<small>Dedicated support admin included</small>}</span>
        <em><LivePlanPrice code={p.code} inr={Number(p.monthly_price_inr)}/></em>
       </label>)}
      </fieldset>
      <label>Your name *<input name="adminName" required autoComplete="name"/></label>
      <div className="onb2"><label>Your email *<input name="adminEmail" type="email" required autoComplete="email"/></label><label>Password (10+) *<input name="password" type="password" minLength={10} required autoComplete="new-password"/></label></div>
      <button className="primary full" disabled={busy}>{busy?'Creating…':`Start ${days}-day Clinic trial`}</button>
      {msg&&<div className="authMessage" role="alert">{msg} {/already used|paid plan|pricing/i.test(msg)&&<a href={withBase('/welcome#pricing')}>See pricing</a>}</div>}
     </form>
     <div className="authNote">Already registered? <Link href="/auth/login">Sign in</Link> · <a href={withBase('/welcome#pricing')}>Compare plans</a> · <a href={REFUND_POLICY_URL}>Refund policy</a></div>
    </>)}
   </section>
  </main>
  <PublicLegal compact/></div>
 )}
