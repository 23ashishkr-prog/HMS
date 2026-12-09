import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildLeadMessage, leadSource} from '../lib/marketingLead'

const files = [
  'app/welcome/page.tsx',
  'app/welcome/layout.tsx',
  'app/welcome/home.css',
  'components/marketing/DemoForm.tsx',
  'components/marketing/DeskTour.tsx',
  'components/marketing/StickyDemo.tsx',
  'components/marketing/LazyJourney.tsx',
  'remotion/HmsJourney.tsx',
]
const source = files.map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n')

test('welcome page has two plans and demo calls only', () => {
  assert.match(source, /Clinic/)
  assert.match(source, /Hospital/)
  assert.equal(source.includes('LivePlanPrice'), false)
  assert.equal(source.includes('30-day'), false)
  assert.equal(/contact sales/i.test(source), false)
  assert.equal(source.includes('Book a free demo'), true)
  assert.equal(source.includes('Book my free demo'), true)
})

test('welcome page leaves out unconfirmed claims and currencies', () => {
  for (const word of ['₹', '£', '€', 'USD', 'INR', 'Google Meet', 'PM-JAY', 'vercel.app', 'one working day', 'data migration', 'offline', 'data isolated', 'PMS']) {
    assert.equal(source.includes(word), false, word)
  }
  assert.equal(/\$\d/.test(source), false)
})

test('lead message keeps facility, plan interest and ad params', () => {
  assert.equal(buildLeadMessage({facility: 'Clinic', search: ''}), 'Facility: Clinic')
  assert.equal(
    buildLeadMessage({facility: 'Hospital (up to 50 beds)', interest: 'Hospital', search: '?utm_source=google&utm_campaign=opd&gclid=abc&unrelated=no'}),
    'Facility: Hospital (up to 50 beds) | Interested plan: Hospital | utm_source=google&utm_campaign=opd&gclid=abc',
  )
  assert.equal(leadSource(''), 'homepage_hero')
  assert.equal(leadSource('Clinic'), 'homepage_plans')
  assert.equal(buildLeadMessage({facility: 'Clinic', search: '?utm_source=' + 'x'.repeat(200)}).length <= 1000, true)
})
