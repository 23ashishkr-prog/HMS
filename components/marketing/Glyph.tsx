/** Small line icons for the welcome page. Decorative; the label next to each one is the name. */
export function Glyph({name}:{name:string}) {
  const common = {width: 28, height: 28, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true}
  if (name === 'opd') return <svg {...common}><circle cx="12" cy="8" r="3"/><path d="M5 19c1.5-3 3.8-4.5 7-4.5S17.5 16 19 19"/></svg>
  if (name === 'ipd') return <svg {...common}><path d="M3 18V10M7 18v-5h10v5M21 18V8M3 18h18"/></svg>
  if (name === 'bill') return <svg {...common}><path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M9 12h6M9 16h6"/></svg>
  if (name === 'pharmacy') return <svg {...common}><rect x="3" y="8" width="18" height="8" rx="4"/><path d="M12 8v8"/></svg>
  if (name === 'lab') return <svg {...common}><path d="M9 3v6L5 19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2l-4-10V3M9 3h6"/></svg>
  if (name === 'whatsapp') return <svg {...common}><path d="M6 18l-1 3 3-1a8 8 0 1 0-2-2z"/></svg>
  if (name === 'abdm') return <svg {...common}><path d="M12 3l7 3v6c0 4.5-3 7-7 9-4-2-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>
  if (name === 'reports') return <svg {...common}><path d="M4 19V10M10 19V5M16 19v-7M22 19H2"/></svg>
  if (name === 'lang') return <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden><text x="2" y="17" fill="currentColor" fontSize="14" fontFamily="ui-sans-serif,system-ui,sans-serif" fontWeight="700">Aa</text></svg>
  return <svg {...common}><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>
}
