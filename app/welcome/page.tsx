import Link from 'next/link'
import {PublicHeader, PublicLegal} from '@/components/PublicChrome'
import {DemoForm} from '@/components/marketing/DemoForm'
import {DeskTour} from '@/components/marketing/DeskTour'
import {Glyph} from '@/components/marketing/Glyph'
import {LazyJourney} from '@/components/marketing/LazyJourney'
import {StickyDemo} from '@/components/marketing/StickyDemo'
import {headers} from 'next/headers'
import {geoCountry, regionFor} from '@/lib/region'
import './home.css'

const CHIPS = [
  ['opd', 'OPD'],
  ['ipd', 'IPD'],
  ['bill', 'Billing & GST'],
  ['pharmacy', 'Pharmacy'],
  ['lab', 'Lab'],
  ['whatsapp', 'WhatsApp'],
] as const

const TILES = [
  ...CHIPS,
  ['abdm', 'ABDM/ABHA'],
  ['reports', 'Reports'],
] as const

const STEPS = [
  ['1', 'Book demo'],
  ['2', 'Set up'],
  ['3', 'Train desks'],
  ['4', 'Go live'],
]

const ROWS: [string, boolean, string][] = [
  ['Registration', true, 'yes'],
  ['Appointments', true, 'yes'],
  ['OPD desk', true, 'yes'],
  ['Billing & GST', false, 'yes'],
  ['IPD', false, 'yes'],
  ['Pharmacy', false, 'yes'],
  ['Lab', false, 'yes'],
  ['WhatsApp', false, 'yes'],
  ['Support admin', false, 'add'],
]

const FAQ = [
  ['What is included?', 'OPD, IPD, billing, pharmacy, lab and WhatsApp.'],
  ['A small clinic?', 'Yes. Registration, appointments, tokens and prescriptions.'],
  ['WhatsApp?', 'Yes, with the patient’s consent.'],
  ['ABHA?', 'HMS is ABDM/ABHA ready.'],
  ['GST invoices?', 'Yes. One invoice for the visit.'],
  ['Languages?', 'English, Hindi, Kannada, Tamil, Telugu, Marathi and Bengali.'],
  ['What does it cost?', 'A quote after the free demo. No charge for the call.'],
  ['How do we book?', 'Share your name and mobile. Our team will contact you to fix a time.'],
]

/** India keeps GST, UPI, ABDM/ABHA and Indian languages; every other country sees neutral, local wording. */
const WORLD: Record<string, string> = {
  'Billing & GST': 'Billing',
  'ABDM/ABHA': 'Integrations',
  'HMS is ABDM/ABHA ready.': '',
  'Yes. One invoice for the visit.': 'Yes. One tax invoice for the visit.',
  'English, Hindi, Kannada, Tamil, Telugu, Marathi and Bengali.': 'English, with more languages on request.',
  'Setup, training, seven languages.': 'Setup, training and support.',
  '7 languages': 'Training',
}
const world = (s: string) => WORLD[s] ?? s

function Mark({yes}:{yes:string}) {
  if (yes === 'yes') return <span className="hmYes" aria-label="Included">✓</span>
  if (yes === 'add') return <span className="hmAdd">Add-on</span>
  return <span className="hmNo" aria-label="Not included">—</span>
}

export default async function WelcomePage({searchParams}:{searchParams?: Promise<Record<string, string | string[] | undefined>>}) {
  const q = (await searchParams)?.country
  const R = regionFor((typeof q === 'string' && q) || geoCountry(await headers()) || 'IN')
  const IN = R.india
  const t = (s: string) => IN ? s : world(s)
  const chips = CHIPS.map(([i, l]) => [i, t(l)] as const)
  const tiles = TILES.map(([i, l]) => [i, t(l)] as const).filter(([i]) => IN || i !== 'abdm')
  const rows = ROWS.map(([l, c, h]) => [t(l), c, h] as [string, boolean, string])
  const faq = FAQ.filter(([q]) => IN || q !== 'ABHA?').map(([q, a]) => [IN || q !== 'GST invoices?' ? q : 'Tax invoices?', t(a)])
  return <div className="hm">
    <PublicHeader links={<>
      <a href="#features">Features</a>
      <a href="#how">How it works</a>
      <a href="#plans">Plans</a>
      <a href="#faq">FAQ</a>
      <a className="homeDemo" href="#demo">Book a free demo</a>
    </>} end={<Link href="/login" className="hmSign">Sign in</Link>}/>
    <main>
      <section className="hmHero" id="demo">
        <div className="pubInner hmHeroGrid">
          <div className="hmCopy">
            <p className="hmEyebrow">{IN ? 'Indian hospitals & clinics' : 'Hospitals & clinics'}</p>
            <h1>Run your whole hospital from one app.</h1>
            <p>OPD to discharge, on one record.</p>
          </div>
          <DemoForm/>
          <ul className="hmChipsRow">
            {chips.map(([icon, label]) => <li key={label}><Glyph name={icon}/>{label}</li>)}
          </ul>
        </div>
      </section>

      <section className="hmBand">
        <div className="pubInner">
          <h2>Every desk</h2>
          <p className="hmLead">One record for the whole hospital.</p>
          <ul className="hmTiles">
            {tiles.map(([icon, label]) => <li key={label}><Glyph name={icon}/><b>{label}</b></li>)}
          </ul>
        </div>
      </section>

      <section className="hmSection" id="video">
        <div className="pubInner">
          <h2>One patient. One visit.</h2>
          <p className="hmLead">A silent tour. Mrs. Priya S. is a sample.</p>
          <LazyJourney/>
          <a className="hmBtn" href="#demo">Book a free demo</a>
        </div>
      </section>

      <section className="hmSection" id="features">
        <div className="pubInner">
          <h2>See each desk</h2>
          <p className="hmLead">The same patient, on every screen.</p>
          <DeskTour india={IN}/>
        </div>
      </section>

      <section className="hmSection">
        <div className="pubInner">
          <h2>On WhatsApp</h2>
          <p className="hmLead">Only with the patient’s consent.</p>
          <ul className="hmTiles hmTiles3">
            <li><Glyph name="whatsapp"/><b>Reminder</b></li>
            <li><Glyph name="whatsapp"/><b>Prescription</b></li>
            <li><Glyph name="bill"/><b>Bill</b></li>
          </ul>
        </div>
      </section>

      <section className="hmSection hmTrust">
        <div className="pubInner">
          <h2>With you</h2>
          <p className="hmLead">{t('Setup, training, seven languages.')}</p>
          <ul className="hmTiles hmTiles3">
            <li><Glyph name="setup"/><b>Setup</b></li>
            <li><Glyph name="lang"/><b>{t('7 languages')}</b></li>
            {IN && <li><Glyph name="abdm"/><b>ABDM/ABHA</b></li>}
          </ul>
        </div>
      </section>

      <section className="hmSection" id="how">
        <div className="pubInner">
          <h2>How it works</h2>
          <ol className="hmSteps">
            {STEPS.map(([n, label]) => <li key={n}><span>{n}</span><b>{label}</b></li>)}
          </ol>
        </div>
      </section>

      <section className="hmSection" id="plans">
        <div className="pubInner">
          <h2>Two options</h2>
          <p className="hmLead">We suggest one on the call.</p>
          <table className="hmCompare">
            <thead><tr><th></th><th>Clinic</th><th>Hospital</th></tr></thead>
            <tbody>
              {rows.map(([label, clinic, hospital]) => <tr key={label}>
                <th scope="row">{label}</th>
                <td>{clinic ? <Mark yes="yes"/> : <Mark yes="no"/>}</td>
                <td>{hospital === 'yes' ? <Mark yes="yes"/> : <Mark yes="add"/>}</td>
              </tr>)}
            </tbody>
          </table>
          <div className="hmPlanBtns">
            <a className="hmBtn" data-interest="Clinic" href="#demo"><small>Clinic</small>Book a free demo</a>
            <a className="hmBtn" data-interest="Hospital" href="#demo"><small>Hospital</small>Book a free demo</a>
          </div>
        </div>
      </section>

      <section className="hmSection" id="faq">
        <div className="pubInner hmFaq">
          <h2>Questions</h2>
          {faq.map(([q, a]) => <details key={q} name="hms-faq">
            <summary>{q}</summary>
            <p>{a}</p>
          </details>)}
        </div>
      </section>

      <section className="hmSection">
        <div className="pubInner hmFinal">
          <h2>See it on a call.</h2>
          <p>Twenty minutes. Your hospital.</p>
          <a className="hmBtn hmBtnLight" href="#demo">Book a free demo</a>
        </div>
      </section>
    </main>
    <PublicLegal/>
    <StickyDemo/>
  </div>
}
