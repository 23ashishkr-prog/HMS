'use client'
import type {ReactNode} from 'react'
import {AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion'

export const JOURNEY_FPS = 30
export const JOURNEY_DURATION = 795
export const JOURNEY_WIDTH = 1920
export const JOURNEY_HEIGHT = 1080

const ink = '#0f172a'
const muted = '#64748b'
const teal = '#0d9488'
const line = '#e2e8f0'
const font = 'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif'

function Mark({id, size = 72}: {id: string; size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
    <defs>
      <linearGradient id={id} x1="12" y1="88" x2="88" y2="12" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#0B2A5B"/>
        <stop offset="0.45" stopColor="#1FB6C9"/>
        <stop offset="1" stopColor="#FF7A6B"/>
      </linearGradient>
    </defs>
    <path d="M36 30C36 13 64 13 64 30Q64 36 70 36C87 36 87 64 70 64Q64 64 64 70C64 87 36 87 36 70Q36 64 30 64C13 64 13 36 30 36Q36 36 36 30Z" fill={`url(#${id})`}/>
  </svg>
}

function fade(frame: number, duration: number) {
  const enter = interpolate(frame, [0, 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
  const exit = interpolate(frame, [duration - 12, duration], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
  return Math.min(enter, exit)
}

function Scene({duration, children}: {duration: number; children: ReactNode}) {
  const frame = useCurrentFrame()
  return <AbsoluteFill style={{opacity: fade(frame, duration), fontFamily: font, color: ink}}>{children}</AbsoluteFill>
}

function Caption({children}: {children: ReactNode}) {
  return <div style={{position: 'absolute', left: 80, right: 80, bottom: 56, background: 'rgba(15,23,42,.92)', color: '#fff', borderRadius: 20, padding: '22px 32px', fontSize: 36, fontWeight: 650, letterSpacing: -0.3}}>{children}</div>
}

function Desk({title, children}: {title: string; children: ReactNode}) {
  return <div style={{width: 1320, background: '#fff', borderRadius: 28, boxShadow: '0 30px 70px rgba(15,23,42,.12)', overflow: 'hidden'}}>
    <div style={{height: 64, display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px', borderBottom: `1px solid ${line}`}}>
      <Mark id={`m-${title}`} size={32}/>
      <b style={{fontSize: 22}}>HMS</b>
      <span style={{marginLeft: 'auto', color: muted, fontSize: 20}}>{title}</span>
    </div>
    <div style={{height: 560, padding: 28}}>{children}</div>
  </div>
}

function Stage({children}: {children: ReactNode}) {
  return <AbsoluteFill style={{background: '#f5f5f7', alignItems: 'center', justifyContent: 'center', paddingBottom: 140}}>{children}</AbsoluteFill>
}

function Title() {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const pop = spring({frame, fps, config: {damping: 14, stiffness: 90}})
  return <Scene duration={85}>
    <AbsoluteFill style={{background: 'linear-gradient(160deg,#f0fdfa,#fff 55%,#f5f5f7)', alignItems: 'center', justifyContent: 'center', paddingBottom: 80}}>
      <div style={{transform: `scale(${0.86 + pop * 0.14})`, textAlign: 'center'}}>
        <Mark id="title-mark" size={120}/>
        <div style={{fontSize: 28, letterSpacing: 2, color: teal, fontWeight: 700, marginTop: 28}}>HMS</div>
        <h1 style={{fontSize: 68, lineHeight: 1.05, letterSpacing: -1.5, margin: '18px 0 12px', fontWeight: 650}}>One patient. One visit. One HMS.</h1>
        <p style={{fontSize: 28, color: muted, margin: 0}}>Mrs. Priya S., 38 · a sample visit</p>
      </div>
    </AbsoluteFill>
  </Scene>
}

function Booking() {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const picked = spring({frame: frame - 28, fps, config: {damping: 12}})
  const bubble = spring({frame: frame - 48, fps, config: {damping: 14}})
  return <Scene duration={100}>
    <Stage>
      <div style={{display: 'flex', gap: 48, alignItems: 'center'}}>
        <div style={{width: 420, height: 760, borderRadius: 48, background: '#0f172a', padding: 16, boxShadow: '0 30px 60px rgba(15,23,42,.25)'}}>
          <div style={{height: '100%', borderRadius: 36, background: '#fff', padding: 22}}>
            <div style={{fontSize: 14, color: teal, fontWeight: 700, letterSpacing: 1}}>BOOK A VISIT</div>
            <div style={{fontSize: 32, fontWeight: 700, margin: '8px 0 18px'}}>Dr. Mehta · General</div>
            {['4:40 pm', '5:10 pm', '5:40 pm'].map((slot, i) => {
              const on = i === 1
              return <div key={slot} style={{marginBottom: 12, borderRadius: 16, padding: '16px 18px', border: `2px solid ${on ? teal : line}`, background: on ? '#f0fdfa' : '#fff', fontSize: 26, fontWeight: 650, transform: on ? `scale(${0.98 + picked * 0.02})` : undefined}}>{slot}{on ? ' · Booked' : ''}</div>
            })}
          </div>
        </div>
        <div style={{width: 460, opacity: bubble, transform: `translateX(${(1 - bubble) * 40}px)`, background: '#dcfce7', borderRadius: 24, padding: 22, fontSize: 26}}>
          <b>WhatsApp</b>
          <p style={{margin: '8px 0 0'}}>Priya, your visit with Dr. Mehta is booked for 5:10 pm.</p>
        </div>
      </div>
    </Stage>
    <Caption>Patient books online. Confirmation on WhatsApp.</Caption>
  </Scene>
}

function FrontDesk() {
  const frame = useCurrentFrame()
  const show = interpolate(frame, [18, 36], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
  const token = spring({frame: frame - 42, fps: 30, config: {damping: 12}})
  return <Scene duration={115}>
    <Stage>
      <Desk title="Front desk">
        <div style={{fontSize: 18, color: muted}}>Mobile number</div>
        <div style={{marginTop: 8, border: `1px solid ${line}`, borderRadius: 16, padding: '16px 18px', fontSize: 32, fontWeight: 650}}>98••••3210</div>
        <div style={{opacity: show, marginTop: 22, display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', borderRadius: 18, padding: 18}}>
          <div>
            <div style={{fontSize: 28, fontWeight: 700}}>Mrs. Priya S.</div>
            <div style={{color: muted, fontSize: 20}}>38 · returning patient · sample</div>
          </div>
          <div style={{opacity: token, transform: `scale(${0.8 + token * 0.2})`, background: teal, color: '#fff', borderRadius: 18, padding: '14px 18px', textAlign: 'center'}}>
            <div style={{fontSize: 14, letterSpacing: 1}}>TOKEN</div>
            <div style={{fontSize: 40, fontWeight: 750}}>#14</div>
          </div>
        </div>
      </Desk>
    </Stage>
    <Caption>Front desk: token in seconds.</Caption>
  </Scene>
}

function Doctor() {
  const frame = useCurrentFrame()
  const lines = ['Paracetamol 500 mg', 'Cetirizine 10 mg', 'Rest, fluids']
  return <Scene duration={130}>
    <Stage>
      <Desk title="Doctor desk">
        <div style={{display: 'grid', gridTemplateColumns: '360px 1fr', gap: 22, height: '100%'}}>
          <div>
            <div style={{fontSize: 16, color: muted, marginBottom: 8}}>History · sample</div>
            {['Mar · Fever', 'Jan · Check-up', 'Oct · Allergy note'].map(item => <div key={item} style={{background: '#f8fafc', borderRadius: 14, padding: '12px 14px', marginBottom: 8, fontSize: 20}}>{item}</div>)}
            <div style={{marginTop: 12, display: 'inline-block', background: '#fff7ed', color: '#9a3412', borderRadius: 999, padding: '8px 12px', fontWeight: 700, fontSize: 18}}>Allergy · Penicillin</div>
          </div>
          <div>
            <div style={{fontSize: 28, fontWeight: 700, marginBottom: 8}}>Mrs. Priya S.</div>
            <div style={{color: muted, marginBottom: 16}}>Vitals 98.4°F · 120/80 · sample</div>
            {lines.map((item, i) => {
              const o = interpolate(frame, [16 + i * 12, 28 + i * 12], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
              return <div key={item} style={{opacity: o, transform: `translateY(${(1 - o) * 10}px)`, borderBottom: `1px solid ${line}`, padding: '12px 0', fontSize: 24}}>{item}</div>
            })}
          </div>
        </div>
      </Desk>
    </Stage>
    <Caption>Doctor sees the full history and writes the prescription.</Caption>
  </Scene>
}

function LabPharmacy() {
  const frame = useCurrentFrame()
  const ready = interpolate(frame, [24, 40], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
  const stock = Math.round(interpolate(frame, [36, 70], [18, 17], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}))
  return <Scene duration={130}>
    <Stage>
      <div style={{display: 'flex', gap: 28}}>
        <Desk title="Laboratory">
          <div style={{fontSize: 26, fontWeight: 700, marginBottom: 12}}>CBC · Mrs. Priya S.</div>
          <div style={{height: 16, borderRadius: 8, background: '#e2e8f0', overflow: 'hidden'}}><div style={{width: `${ready * 100}%`, height: '100%', background: teal}}/></div>
          <div style={{marginTop: 18, fontSize: 28, fontWeight: 700, color: teal, opacity: ready}}>Report ready</div>
          <div style={{color: muted, marginTop: 8}}>Sample result, not a real patient</div>
        </Desk>
        <Desk title="Pharmacy">
          <div style={{fontSize: 26, fontWeight: 700}}>Prescription received</div>
          <div style={{marginTop: 16, fontSize: 22, color: muted}}>Paracetamol 500 mg</div>
          <div style={{marginTop: 22, fontSize: 32, fontWeight: 750}}>{stock} packs left · sample</div>
          <div style={{marginTop: 16, display: 'inline-block', background: '#f0fdfa', color: teal, borderRadius: 999, padding: '8px 14px', fontWeight: 700}}>Dispensed</div>
        </Desk>
      </div>
    </Stage>
    <Caption>Lab and pharmacy work from the same record.</Caption>
  </Scene>
}

function Billing() {
  const frame = useCurrentFrame()
  const rows = ['Consultation', 'Laboratory', 'Medicines', 'GST invoice']
  const paid = interpolate(frame, [70, 86], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
  return <Scene duration={115}>
    <Stage>
      <Desk title="Billing">
        {rows.map((row, i) => {
          const o = interpolate(frame, [8 + i * 10, 20 + i * 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
          return <div key={row} style={{opacity: o, display: 'flex', justifyContent: 'space-between', padding: '14px 0', borderBottom: `1px solid ${line}`, fontSize: 28}}>
            <span>{row}</span><span style={{color: muted}}>Added</span>
          </div>
        })}
        <div style={{display: 'flex', gap: 12, marginTop: 22, alignItems: 'center'}}>
          <span style={{border: `2px solid ${teal}`, color: teal, borderRadius: 999, padding: '8px 16px', fontWeight: 700, fontSize: 22}}>UPI</span>
          <span style={{opacity: paid, background: teal, color: '#fff', borderRadius: 999, padding: '8px 16px', fontWeight: 700, fontSize: 22}}>Paid</span>
        </div>
      </Desk>
    </Stage>
    <Caption>One GST bill for everything.</Caption>
  </Scene>
}

function WhatsApp() {
  const frame = useCurrentFrame()
  const notes = ['Prescription', 'Lab report', 'GST invoice']
  return <Scene duration={100}>
    <Stage>
      <div style={{width: 460, height: 780, borderRadius: 48, background: '#0f172a', padding: 16}}>
        <div style={{height: '100%', borderRadius: 36, background: '#ecfdf5', padding: 22}}>
          <div style={{fontWeight: 750, fontSize: 24, marginBottom: 16}}>HMS · WhatsApp</div>
          {notes.map((note, i) => {
            const o = interpolate(frame, [10 + i * 14, 24 + i * 14], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
            return <div key={note} style={{opacity: o, transform: `translateY(${(1 - o) * 16}px)`, background: '#fff', borderRadius: 18, padding: 16, marginBottom: 12, fontSize: 24}}>
              <b>{note}</b>
              <div style={{color: muted, fontSize: 18}}>For Mrs. Priya S. · sample</div>
            </div>
          })}
        </div>
      </div>
    </Stage>
    <Caption>Prescription, reports and bill on the patient's WhatsApp.</Caption>
  </Scene>
}

function Owner() {
  const frame = useCurrentFrame()
  const tiles = [['OPD patients', '86'], ['Beds in use', '9 / 40'], ['Lab pending', '6']]
  return <Scene duration={55}>
    <Stage>
      <div style={{textAlign: 'center'}}>
        <div style={{fontSize: 18, letterSpacing: 2, color: teal, fontWeight: 700, marginBottom: 18}}>SAMPLE FIGURES</div>
        <div style={{display: 'flex', gap: 22}}>
          {tiles.map(([label, value], i) => {
            const o = interpolate(frame, [6 + i * 8, 20 + i * 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
            return <div key={label} style={{opacity: o, width: 320, background: '#fff', borderRadius: 24, padding: 28, boxShadow: '0 16px 40px rgba(15,23,42,.08)'}}>
              <div style={{color: muted, fontSize: 20}}>{label}</div>
              <div style={{fontSize: 64, fontWeight: 720, letterSpacing: -1}}>{value}</div>
              <div style={{color: muted}}>sample</div>
            </div>
          })}
        </div>
      </div>
    </Stage>
    <Caption>Your day at a glance.</Caption>
  </Scene>
}

function EndCard() {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const pop = spring({frame, fps, config: {damping: 14}})
  return <Scene duration={45}>
    <AbsoluteFill style={{background: 'linear-gradient(160deg,#f0fdfa,#fff)', alignItems: 'center', justifyContent: 'center'}}>
      <div style={{textAlign: 'center', transform: `scale(${0.94 + pop * 0.06})`}}>
        <Mark id="end-mark" size={100}/>
        <div style={{fontSize: 64, fontWeight: 700, marginTop: 18}}>HMS</div>
        <p style={{fontSize: 32, color: muted}}>Run your whole hospital from one app.</p>
      </div>
    </AbsoluteFill>
  </Scene>
}

export const HmsJourney = () => {
  return <AbsoluteFill style={{background: '#f5f5f7', fontFamily: font}}>
    <Sequence from={0} durationInFrames={85}><Title/></Sequence>
    <Sequence from={75} durationInFrames={100}><Booking/></Sequence>
    <Sequence from={165} durationInFrames={115}><FrontDesk/></Sequence>
    <Sequence from={270} durationInFrames={130}><Doctor/></Sequence>
    <Sequence from={390} durationInFrames={130}><LabPharmacy/></Sequence>
    <Sequence from={510} durationInFrames={115}><Billing/></Sequence>
    <Sequence from={615} durationInFrames={100}><WhatsApp/></Sequence>
    <Sequence from={705} durationInFrames={55}><Owner/></Sequence>
    <Sequence from={750} durationInFrames={45}><EndCard/></Sequence>
  </AbsoluteFill>
}
