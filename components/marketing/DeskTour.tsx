'use client'
import {useState} from 'react'

const DESKS = [
  {id: '01', name: 'Front desk & OPD', title: 'Register a patient and give a token in seconds', copy: 'Type the mobile number and the old patient comes up. Scan the Aadhaar QR, collect the fee, print the token.', points: ['Old patients are not added twice', 'Walk-ins and online bookings on one list', 'Token and queue on the waiting-room screen', 'ABDM/ABHA ready at registration']},
  {id: '02', name: 'Appointments', title: 'Bookings and reminders on WhatsApp', copy: 'Set each doctor’s timings once. Patients book online or by QR, and a reminder goes out before the visit.', points: ['Public booking page', 'QR at reception', 'WhatsApp reminders, with consent', 'Each doctor’s timings in one place']},
  {id: '03', name: 'Doctor desk', title: 'Today’s prescription with the full history on one screen', copy: 'Past visits, vitals, reports and medicines sit beside today’s e-prescription. Dictate notes in English or Hindi.', points: ['Templates and repeat last prescription', 'Allergy alerts', 'Notes in English or Hindi', 'AI suggestions the doctor checks before saving']},
  {id: '04', name: 'Billing & GST', title: 'One bill for consultation, tests, medicines and the bed', copy: 'Charges from every desk land on one bill. Take cash, UPI or card and send the GST invoice on WhatsApp.', points: ['GST invoices', 'Discounts and refunds tracked', 'Insurance and TPA on the same bill', 'Cash, UPI or card']},
  {id: '05', name: 'Pharmacy & Lab', title: 'Stock, expiry and lab reports in the same record', copy: 'Pharmacy sees the prescription, lab sees the orders, and results go back to the doctor and the patient.', points: ['Stock and expiry alerts', 'Lab worklist and reports', 'Reports on WhatsApp', 'One patient record']},
  {id: '06', name: 'IPD & discharge', title: 'Beds, nursing and the discharge summary', copy: 'A bed board, admissions, nursing notes, and a discharge summary with the final bill.', points: ['Bed occupancy', 'Nursing notes', 'Discharge summary', 'Clearance before discharge']},
  {id: '07', name: 'Owner’s view', title: 'Today’s patients and collection, anywhere', copy: 'A daily picture of patients, collections and dues, on a phone or a PC.', points: ['Doctor-wise OPD', 'Cash, UPI and card split', 'Dues list', 'The same figures on phone and PC']},
]

export function DeskTour() {
  const [tab, setTab] = useState(0)
  const desk = DESKS[tab]
  return <div className="hmDesks">
    <div className="hmTabList" role="tablist" aria-label="Hospital desks">
      {DESKS.map((item, index) => <button key={item.id} role="tab" type="button" aria-selected={index === tab} className={index === tab ? 'on' : ''} onClick={() => setTab(index)}><span>{item.id}</span>{item.name}</button>)}
    </div>
    <article key={desk.id} className="hmMock" role="tabpanel">
      <p className="hmKicker">{desk.id} {desk.name}</p>
      <h3>{desk.title}</h3>
      <p>{desk.copy}</p>
      <ul>{desk.points.map(point => <li key={point}>{point}</li>)}</ul>
      <a href="#demo">See this in a demo</a>
    </article>
  </div>
}
