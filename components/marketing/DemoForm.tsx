'use client'
import {FormEvent, useEffect, useState} from 'react'
import {withBase} from '@/lib/basePath'
import {buildLeadMessage, leadSource} from '@/lib/marketingLead'

const FACILITIES = ['Clinic', 'Nursing home', 'Hospital (up to 50 beds)', 'Hospital (50+ beds)', 'Diagnostic / lab centre']

function digits(value: string) {
  const only = value.replace(/\D/g, '')
  return only.length > 10 ? only.slice(-10) : only
}

export function DemoForm() {
  const [step, setStep] = useState<1 | 2>(1)
  const [facility, setFacility] = useState('')
  const [interest, setInterest] = useState('')
  const [name, setName] = useState('')
  const [hospitalName, setHospitalName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [city, setCity] = useState('')
  const [beds, setBeds] = useState('')
  const [website, setWebsite] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState(false)
  const hospital = /hospital/i.test(facility)

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement | null)?.closest('a[data-interest]')
      if (!link) return
      setInterest(link.getAttribute('data-interest') || '')
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (step === 1) {
      setMsg(facility ? '' : 'Choose what you run.')
      if (facility) setStep(2)
      return
    }
    const mobile = digits(phone)
    if (mobile.length !== 10) {setMsg('Enter a 10-digit mobile number.'); return}
    setBusy(true)
    setMsg('')
    try {
      const message = buildLeadMessage({facility, interest, search: window.location.search})
      const body: Record<string, string> = {name, hospitalName, phone: `+91${mobile}`, message, source: leadSource(interest), website}
      if (email) body.email = email
      if (city) body.city = city
      if (hospital && beds) body.beds = beds
      const response = await fetch(withBase('/api/public/lead'), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})
      const data = await response.json()
      if (!response.ok) setMsg(data.error || 'Please try again.')
      else setDone(true)
    } catch {
      setMsg('Network error, please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (done) return <div className="hmThanks"><h3>Thank you</h3><p>Our team will contact you to fix a time.</p></div>

  return <form className="hmForm" id="demo-form" onSubmit={submit}>
    <h2>Book a free demo</h2>
    <p>A 20-minute video call. We show HMS set up like your hospital.</p>
    <div className="hmStepLabel">Step {step} of 2</div>
    {step === 1 ? <>
      <fieldset>
        <legend>What do you run?</legend>
        <div className="hmChips">
          {FACILITIES.map(item => <button key={item} type="button" className={'hmChip' + (facility === item ? ' on' : '')} aria-pressed={facility === item} onClick={() => {setFacility(item); setMsg('')}}>{item}</button>)}
        </div>
        <small>We tailor the demo to your setup.</small>
      </fieldset>
      <button className="primary full" type="submit">Continue</button>
    </> : <>
      {interest ? <p className="hmFocus">Demo focus: {interest}</p> : null}
      <label>Your name<input required autoComplete="name" placeholder="Dr. …" value={name} onChange={e => setName(e.target.value)}/></label>
      <label>Hospital / clinic name<input required autoComplete="organization" value={hospitalName} onChange={e => setHospitalName(e.target.value)}/></label>
      <label>Mobile number<span className="hmPhone"><span>+91</span><input required inputMode="numeric" autoComplete="tel" placeholder="98765 43210" value={phone} onChange={e => setPhone(digits(e.target.value))}/></span></label>
      <label>E-mail <span>optional</span><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}/></label>
      <label>City <span>optional</span><input autoComplete="address-level2" value={city} onChange={e => setCity(e.target.value)}/></label>
      {hospital ? <label>Beds <span>optional</span><input inputMode="numeric" value={beds} onChange={e => setBeds(e.target.value.replace(/\D/g, '').slice(0, 4))}/></label> : null}
      <input className="hmHp" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={e => setWebsite(e.target.value)}/>
      <button className="primary full" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Book my free demo'}</button>
      <button type="button" className="hmBack" onClick={() => {setStep(1); setMsg('')}}>Back</button>
    </>}
    {msg ? <div className="authMessage" role="alert">{msg}</div> : null}
    <p className="hmFine">We use your details only to arrange your demo. No charge. No need to decide on the call.</p>
  </form>
}
