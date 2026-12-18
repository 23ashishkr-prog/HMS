/** Reference prices for visitors. Razorpay always charges the INR list price. */
import {currencyOf} from './region'
/** Any ISO 4217 code: the visitor's local currency. */
export type DisplayCurrency=string
export type FxCurrency=string
const isCode=(x:string)=>/^[A-Z]{3}$/.test(x)
export type FxVia='currency'|'country'|'geo'|'default'

/** Foreign units for one rupee, used only when the daily rate source is down. */
export const FALLBACK_PER_INR:Record<string,number>={USD:1/84,GBP:1/123,EUR:1/103,AED:1/22.9,SAR:1/22.4,QAR:1/23,KWD:1/273,BHD:1/223,OMR:1/218,CAD:1/61,AUD:1/55,NZD:1/50,SGD:1/63,MYR:1/19,CHF:1/96,SEK:1/8,NOK:1/7.8,DKK:1/12.5,PLN:1/21,ZAR:1/4.7,KES:1/0.65,EGP:1/1.7,JPY:1.8,HKD:1/10.8,CNY:1/11.7,BDT:1.42,LKR:3.5,NPR:1.6,PKR:3.3,PHP:0.68,THB:0.42,MXN:0.23,BRL:0.066,TRY:0.4,ILS:1/22.5}

export function isDisplayCurrency(v:unknown):v is DisplayCurrency{return isCode(String(v??'').trim().toUpperCase())}

/** The visitor's local currency (USD for a country we do not know). */
export function currencyForCountry(country:string|null|undefined):DisplayCurrency{return currencyOf(country)}

/** Query currency wins, then a country code, then the edge geo header, then USD. */
export function resolveDisplay(opts:{currency?:string|null;country?:string|null;geo?:string|null}):{currency:DisplayCurrency;via:FxVia;country:string|null}{
 const cur=String(opts.currency??'').trim().toUpperCase()
 if(isCode(cur))return {currency:cur,via:'currency',country:null}
 const country=String(opts.country??'').trim().toUpperCase()
 if(/^[A-Z]{2}$/.test(country))return {currency:currencyForCountry(country),via:'country',country}
 const geo=String(opts.geo??'').trim().toUpperCase()
 if(/^[A-Z]{2}$/.test(geo))return {currency:currencyForCountry(geo),via:'geo',country:geo}
 return {currency:'USD',via:'default',country:null}
}

export function convertInr(inr:number,perInr:number|null){
 if(perInr==null||!(perInr>0)||!Number.isFinite(inr))return null
 const n=inr*perInr
 return Number.isFinite(n)?n:null
}

/** `currency=GBP` or `country=DE` to keep on later links in this tab. */
export function fxParamFromSearch(search:string):string|null{
 const q=new URLSearchParams(search.startsWith('?')?search.slice(1):search)
 const currency=(q.get('currency')||'').toUpperCase()
 if(isCode(currency))return 'currency='+currency
 const country=(q.get('country')||'').toUpperCase()
 if(/^[A-Z]{2}$/.test(country))return 'country='+country
 return null
}

export function hrefWithFx(path:string,stored:string|null){
 if(!stored)return path
 const hashAt=path.indexOf('#')
 const hash=hashAt>=0?path.slice(hashAt):''
 const base=hashAt>=0?path.slice(0,hashAt):path
 if(/[?&](currency|country)=/i.test(base))return path
 return base+(base.includes('?')?'&':'?')+stored+hash
}

type Cache={day:string;fx:'live'|'fallback';rates:Record<string,number>}
let live:Cache|null=null
let failedAt=0

export async function dailyRates():Promise<Cache>{
 const day=new Date().toISOString().slice(0,10)
 if(live&&live.day===day)return live
 if(failedAt&&Date.now()-failedAt<5*60*1000)return {day,fx:'fallback',rates:FALLBACK_PER_INR}
 try{
  const ac=new AbortController()
  const timer=setTimeout(()=>ac.abort(),2500)
  const res=await fetch('https://open.er-api.com/v6/latest/INR',{signal:ac.signal,cache:'no-store'})
  clearTimeout(timer)
  const body=await res.json()
  const rates:Record<string,number>={};for(const [k,v] of Object.entries(body?.rates||{}))if(Number(v)>0)rates[k]=Number(v)
  if(!res.ok||!(rates.USD>0&&rates.USD<1))throw new Error('fx')
  live={day,fx:'live',rates}
  failedAt=0
  return live
 }catch{
  failedAt=Date.now()
  return {day,fx:'fallback',rates:FALLBACK_PER_INR}
 }
}
