'use client'
/** Small shared pieces for the operations screens (accounts, reports, store, equipment, support, referrals). */
import {useEffect,useState} from 'react'
import {tabValue,withTab} from '@/lib/tabs'

const istToday=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10)
const addDays=(d:string,n:number)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400e3).toISOString().slice(0,10)
export type Period={from:string;to:string}
export function presetPeriod(k:string):Period{const t=istToday()
 if(k==='today')return {from:t,to:t}
 if(k==='7d')return {from:addDays(t,-6),to:t}
 if(k==='30d')return {from:addDays(t,-29),to:t}
 if(k==='lastMonth'){const first=t.slice(0,8)+'01';const end=addDays(first,-1);return {from:end.slice(0,8)+'01',to:end}}
 if(k==='fy'){const y=Number(t.slice(0,4)),m=Number(t.slice(5,7));const s=m>=4?y:y-1;return {from:`${s}-04-01`,to:t}}
 return {from:t.slice(0,8)+'01',to:t}}

/** From / to dates with quick presets. */
export function PeriodBar({value,onChange,extra}:{value:Period;onChange:(p:Period)=>void;extra?:React.ReactNode}){
 const P:[string,string][]=[['today','Today'],['7d','7 days'],['month','This month'],['lastMonth','Last month'],['30d','30 days'],['fy','This financial year']]
 return <div className="actionRow opsPeriod">
  <label>From <input type="date" value={value.from} max={value.to} onChange={e=>e.target.value&&onChange({...value,from:e.target.value})}/></label>
  <label>To <input type="date" value={value.to} min={value.from} max={istToday()} onChange={e=>e.target.value&&onChange({...value,to:e.target.value})}/></label>
  {P.map(([k,l])=><button key={k} type="button" className="chip" onClick={()=>onChange(presetPeriod(k))}>{l}</button>)}
  {extra}
 </div>}

/** Download rows as a CSV file (opens in Excel). */
export function downloadCsv(name:string,rows:Record<string,unknown>[]){
 if(!rows.length)return
 const cols=Object.keys(rows[0]);const esc=(v:unknown)=>{const s=v==null?'':String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
 const csv='﻿'+[cols.join(','),...rows.map(r=>cols.map(c=>esc(r[c])).join(','))].join('\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=name.replace(/[^\w.-]+/g,'_')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
export function CsvButton({name,rows}:{name:string;rows:Record<string,unknown>[]}){return <button type="button" disabled={!rows.length} onClick={()=>downloadCsv(name,rows)}>Export CSV</button>}

/** A row of headline numbers. */
export function Kpis({items}:{items:[string,React.ReactNode][]}){return <div className="kpis">{items.map(([l,v])=><div key={l} className="kpi"><small>{l}</small><b>{v}</b></div>)}</div>}

/** Horizontal bars for a few labelled values (largest first). The value is printed beside each bar. */
export function Bars({rows,fmt=(n:number)=>n.toLocaleString('en-IN')}:{rows:{label:string;value:number}[];fmt?:(n:number)=>string}){
 const max=Math.max(1,...rows.map(r=>Math.abs(r.value)))
 if(!rows.length)return <p className="emptyState">Nothing in this period.</p>
 return <div className="opsBars">{rows.map(r=><div key={r.label} className="opsBar"><span className="opsBarLabel">{r.label}</span><span className="opsBarTrack"><span style={{width:Math.max(2,Math.abs(r.value)/max*100)+'%'}}/></span><b>{fmt(r.value)}</b></div>)}</div>}

/** Tabs kept in the URL (?tab=) like the other desks. */
export function useTab(ids:readonly string[]){const[tab,setTab]=useState(ids[0])
 useEffect(()=>{setTab(tabValue(location.search,'tab',ids,ids[0]))},[])
 const go=(id:string)=>{setTab(id);history.replaceState(null,'',location.pathname+withTab(location.search,'tab',id,ids[0]))}
 return [tab,go] as const}
export function TabBar({tabs,tab,go}:{tabs:readonly (readonly [string,string])[];tab:string;go:(id:string)=>void}){
 return <div className="tabs insTabs" role="tablist">{tabs.map(([id,l])=><button key={id} type="button" role="tab" aria-selected={tab===id} className={tab===id?'chip on':'chip'} onClick={()=>go(id)}>{l}</button>)}</div>}

export const label=(s:string)=>s?s.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase()):''
export const dOnly=(s?:string|null)=>s?new Date(s.length===10?s+'T00:00:00+05:30':s).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric'}):'—'
