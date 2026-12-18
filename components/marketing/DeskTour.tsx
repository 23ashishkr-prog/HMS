'use client'
import {useState} from 'react'

/** Outside India the tour drops ABDM, GST and UPI for neutral wording. */
const WORLD:Record<string,string> = {'ABDM/ABHA':'ID scan','One GST bill.':'One bill.','UPI or cash':'Card or cash','GST invoice':'Tax invoice','UPI':'Card','98••••3210':'50••••4567'}
const DESKS = [
  {id: '01', name: 'Front desk', caption: 'Token in seconds.', checks: ['Mobile lookup', 'Token queue', 'ABDM/ABHA']},
  {id: '02', name: 'Appointments', caption: 'Booked, then a reminder.', checks: ['Online booking', 'QR at reception', 'WhatsApp']},
  {id: '03', name: 'Doctor', caption: 'History and the prescription.', checks: ['Past visits', 'E-prescription', 'Allergy alert']},
  {id: '04', name: 'Billing', caption: 'One GST bill.', checks: ['Consult and tests', 'UPI or cash', 'Insurance']},
  {id: '05', name: 'Pharmacy', caption: 'From prescription to stock.', checks: ['Prescription in', 'Stock count', 'Expiry']},
  {id: '06', name: 'Lab', caption: 'Order in. Report out.', checks: ['Worklist', 'Report ready', 'On WhatsApp']},
  {id: '07', name: 'IPD', caption: 'Beds and discharge.', checks: ['Bed board', 'Nursing notes', 'Discharge']},
]

function Screen({id, t}:{id:string; t:(s:string)=>string}) {
  if (id === '01') return <div className="hmScreen" aria-hidden>
    <small>Mobile</small><b>{t('98••••3210')}</b>
    <div className="hmScreenRow"><span>Mrs. Priya S.</span><em>Token 14</em></div>
  </div>
  if (id === '02') return <div className="hmScreen" aria-hidden>
    <div className="hmScreenRow"><span>5:10 pm</span><em>Booked</em></div>
    <div className="hmScreenRow"><span>WhatsApp</span><em>Confirmed</em></div>
  </div>
  if (id === '03') return <div className="hmScreen" aria-hidden>
    <small>History</small>
    <div className="hmScreenRow"><span>Paracetamol</span><em>Rx</em></div>
    <div className="hmScreenRow"><span>Penicillin</span><em>Allergy</em></div>
  </div>
  if (id === '04') return <div className="hmScreen" aria-hidden>
    <div className="hmScreenRow"><span>Consultation</span><em>Added</em></div>
    <div className="hmScreenRow"><span>Laboratory</span><em>Added</em></div>
    <div className="hmScreenRow"><span>{t('GST invoice')}</span><em>{t('UPI')}</em></div>
  </div>
  if (id === '05') return <div className="hmScreen" aria-hidden>
    <div className="hmScreenRow"><span>Paracetamol</span><em>In</em></div>
    <div className="hmScreenRow"><span>Packs left</span><em>17 · sample</em></div>
  </div>
  if (id === '06') return <div className="hmScreen" aria-hidden>
    <div className="hmScreenRow"><span>CBC</span><em>Ready</em></div>
    <small>Sample report</small>
  </div>
  return <div className="hmScreen" aria-hidden>
    <div className="hmScreenRow"><span>Bed 12</span><em>Occupied</em></div>
    <div className="hmScreenRow"><span>Discharge</span><em>Summary</em></div>
  </div>
}

export function DeskTour({india = true}:{india?:boolean}) {
  const [tab, setTab] = useState(0)
  const t = (x:string) => india ? x : WORLD[x] || x
  const desk = DESKS[tab]
  return <div className="hmDesks">
    <div className="hmTabList" role="tablist" aria-label="Hospital desks">
      {DESKS.map((item, index) => <button key={item.id} role="tab" type="button" aria-selected={index === tab} className={index === tab ? 'on' : ''} onClick={() => setTab(index)}><span>{item.id}</span>{item.name}</button>)}
    </div>
    <article key={desk.id} className="hmMock" role="tabpanel">
      <Screen id={desk.id} t={t}/>
      <p className="hmCaption">{t(desk.caption)}</p>
      <ul className="hmChecks">{desk.checks.map(item => <li key={item}>{t(item)}</li>)}</ul>
      <a href="#demo">Book a free demo</a>
    </article>
  </div>
}
