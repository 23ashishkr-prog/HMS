import Link from 'next/link'
import {PublicHeader, PublicLegal} from '@/components/PublicChrome'
import {DemoForm} from '@/components/marketing/DemoForm'
import {DeskTour} from '@/components/marketing/DeskTour'
import {LazyJourney} from '@/components/marketing/LazyJourney'
import {StickyDemo} from '@/components/marketing/StickyDemo'
import './home.css'

const FACILITIES = [
  ['Clinic', 'A single doctor or a polyclinic'],
  ['Nursing home', 'A small inpatient home'],
  ['Hospital', 'Several specialties, with beds'],
  ['Diagnostic centre', 'Lab and imaging'],
]

const WA = [
  ['Appointment reminder', 'The time, the doctor and a short note before the visit.'],
  ['Prescription and lab report', 'The prescription and the report, in the same chat.'],
  ['Bill', 'The GST invoice, when the patient wants it there.'],
]

const STEPS = [
  ['Book a free demo', 'A 20-minute video call, set up like your hospital.'],
  ['Setup', 'Departments, doctors, fees, GST details and letterhead.'],
  ['Train each desk', 'Front desk, doctor, billing, pharmacy and the ward, each on its own screen.'],
  ['Go live', 'Start the day’s OPD on HMS.'],
]

const FAQ = [
  ['What does HMS include?', 'OPD, appointments and tokens, the doctor desk and e-prescription, billing with GST invoices, pharmacy, lab, IPD and discharge, and patient messages on WhatsApp.'],
  ['Is HMS suitable for a small clinic?', 'Yes. A clinic can use registration, appointments, tokens and prescriptions.'],
  ['Can patients get reports and bills on WhatsApp?', 'Yes, with the patient’s consent.'],
  ['Does HMS support ABHA / ABDM?', 'HMS is ABDM/ABHA ready. An ABHA ID can be created or linked during registration.'],
  ['Does it make GST invoices?', 'Yes. Consultation, tests, medicines and the bed can sit on one GST invoice.'],
  ['Our staff are not comfortable with computers. Can they use it?', 'Each desk has one screen. Those screens are in English, Hindi, Kannada, Tamil, Telugu, Marathi and Bengali, and there is a first-login tour.'],
  ['How much does HMS cost?', 'We share a quote after the free demo, based on your hospital’s size and the modules you need.'],
  ['How do I book a demo?', 'Tap Book a free demo and share your name and mobile number. Our team will contact you to fix a time.'],
]

export default function Welcome() {
  return <main className="hm">
    <PublicHeader
      links={<><a href="#features">Features</a><a href="#how">How it works</a><a href="#plans">Plans</a><a href="#faq">FAQ</a><a className="homeDemo" href="#demo">Book a free demo</a></>}
      end={<Link className="hmSign" href="/auth/login">Sign in</Link>}
    />
    <section className="hmHero" id="demo">
      <div className="pubInner hmHeroGrid">
        <div className="hmCopy">
          <span className="hmEyebrow">Made for Indian hospitals &amp; clinics</span>
          <h1>Run your whole hospital from one app.</h1>
          <p>OPD, IPD, billing, pharmacy, lab and a patient app on WhatsApp. Made for Indian hospitals, from a single-doctor clinic to a multi-speciality hospital.</p>
        </div>
        <DemoForm/>
        <div className="hmPerks">
          <ul>
            <li>Staff screens in English, Hindi, Kannada, Tamil, Telugu, Marathi and Bengali</li>
          </ul>
          <p className="hmChipsRow">ABDM/ABHA ready · GST invoices · DPDP consent · Works on phone, tablet and PC</p>
        </div>
      </div>
    </section>

    <section className="hmBand hmReveal" aria-label="Built for">
      <div className="pubInner">
        <p className="hmKicker">Built for</p>
        <ul className="hmBuilt">
          {FACILITIES.map(([name, note]) => <li key={name}><b>{name}</b><span>{note}</span></li>)}
        </ul>
      </div>
    </section>

    <section className="hmSection hmReveal" id="video">
      <div className="pubInner">
        <h2>Watch one patient go through your hospital.</h2>
        <p className="hmLead">A short, silent tour of HMS, from the front desk to the bill, the pharmacy and WhatsApp. Mrs. Priya S. is a sample patient.</p>
        <LazyJourney/>
        <a className="hmBtn" href="#demo">Book a free demo</a>
      </div>
    </section>

    <section className="hmSection hmReveal" id="features">
      <div className="pubInner">
        <h2>One HMS for every desk in your hospital.</h2>
        <p className="hmLead">Each desk gets its own simple screen, and everyone works from the same patient record.</p>
        <DeskTour/>
      </div>
    </section>

    <section className="hmSection hmReveal">
      <div className="pubInner">
        <h2>Your patients already use WhatsApp. HMS meets them there.</h2>
        <div className="hmWa">
          {WA.map(([title, copy], index) => <article key={title} className="hmCard" style={{animationDelay: `${index * 60}ms`}}>
            <div className="hmPhoneMock" aria-hidden><b>{title}</b><span>With consent</span></div>
            <h3>{title}</h3>
            <p>{copy}</p>
          </article>)}
        </div>
        <p className="hmFine">Sent only with the patient’s consent.</p>
      </div>
    </section>

    <section className="hmSection">
      <div className="pubInner hmTrust hmReveal">
        <h2>What happens if we get stuck?</h2>
        <p>Ask us this on the demo call. Here is how we work.</p>
        <div className="hmTrustGrid">
          <article><h3>Setup help</h3><p>On the demo we go through departments, doctors, fees and letterhead with you.</p></article>
          <article><h3>Training in your language</h3><p>Staff screens in 7 Indian languages, plus a first-login tour.</p></article>
          <article><h3>ABDM/ABHA ready</h3><p>GST invoices, and WhatsApp messages only with the patient’s consent.</p></article>
        </div>
        <a className="hmBtn hmBtnLight" href="#demo">Book a free demo</a>
      </div>
    </section>

    <section className="hmSection hmReveal" id="how">
      <div className="pubInner">
        <h2>From the demo call to the first OPD.</h2>
        <ol className="hmSteps">
          {STEPS.map(([title, copy], index) => <li key={title}><span>{index + 1}</span><h3>{title}</h3><p>{copy}</p></li>)}
        </ol>
      </div>
    </section>

    <section className="hmSection hmReveal" id="plans">
      <div className="pubInner">
        <h2>Two simple options.</h2>
        <p className="hmLead">Not sure which fits? We will recommend one on the demo call.</p>
        <div className="hmPlans">
          <article className="hmCard">
            <h3>Clinic</h3>
            <p>For clinics, polyclinics and small nursing homes running OPD.</p>
            <ul>
              <li>Patient registration and the patient record</li>
              <li>Appointments, online booking and the token queue</li>
              <li>Doctor OPD desk and e-prescription</li>
              <li>Front-desk check-in</li>
            </ul>
            <a className="hmBtn" href="#demo" data-interest="Clinic">Book a free demo</a>
          </article>
          <article className="hmCard hmHot">
            <span className="hmTag">Full hospital</span>
            <h3>Hospital</h3>
            <p>For hospitals with IPD, a pharmacy and a lab.</p>
            <ul>
              <li>Everything in Clinic</li>
              <li>Billing with GST invoices, insurance and TPA</li>
              <li>IPD: beds, nursing, discharge</li>
              <li>Pharmacy: stock and expiry</li>
              <li>Laboratory and radiology worklists</li>
              <li>WhatsApp for patients, and an AI assistant the doctor checks</li>
              <li>You can add one dedicated support admin</li>
            </ul>
            <a className="hmBtn" href="#demo" data-interest="Hospital">Book a free demo</a>
          </article>
        </div>
      </div>
    </section>

    <section className="hmSection hmReveal" id="faq">
      <div className="pubInner hmFaq">
        <h2>Questions hospitals ask us.</h2>
        {FAQ.map(([q, a]) => <details key={q} name="hms-faq"><summary>{q}</summary><p>{a}</p></details>)}
      </div>
    </section>

    <section className="hmSection">
      <div className="pubInner hmFinal hmReveal">
        <h2>See HMS set up for a hospital like yours.</h2>
        <p>A 20-minute video call. We register a patient, write a prescription and make a bill, the way your hospital works.</p>
        <a className="hmBtn" href="#demo">Book a free demo</a>
      </div>
    </section>
    <PublicLegal/>
    <StickyDemo/>
  </main>
}
