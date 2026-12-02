/** Doctor's prescription vs pharmacy stock: when the prescribed medicine is out of stock (or not stocked), suggest an
 *  in-stock medicine with the same generic and strength. Advice only: the prescription is saved as written. */
import {Db} from './core';import {medKey,sameDrug} from '../rxmatch'
const strength=(s:string)=>(String(s||'').toLowerCase().match(/\d+(\.\d+)?\s*(mg|mcg|g|ml|iu)/)||[''])[0].replace(/\s+/g,'')
export type StockRow={id:string;name:string;strength:string|null;form:string|null;generic_name:string|null;in_stock:number}
export async function stockRows(db:Db,hid:string):Promise<StockRow[]>{return (await db.query("select m.id,m.name,m.strength,m.form,m.generic_name,coalesce((select sum(b.quantity) from medicine_batches b where b.medicine_id=m.id and b.quantity>0 and b.expiry_date>=(now() at time zone 'Asia/Kolkata')::date),0)::int in_stock from medicines m where m.hospital_id=$1 and m.active",[hid])).rows}
/** The generic of a stock row: its generic_name when set, else its own name. */
const gen=(m:StockRow)=>medKey(m.generic_name||m.name)
const label=(m:StockRow)=>[m.name,m.strength,m.form].filter(Boolean).join(' ')
export function stockAdvice(prescribed:string,stock:StockRow[]):{message:string;substitutes:{id:string;name:string;in_stock:number}[]}|null{
 const want=String(prescribed||'').trim();if(!want)return null
 // The medicine the doctor named (by its own name); if none, the stock rows whose generic is what was typed.
 const named=stock.filter(m=>sameDrug(want,m.name,m.strength));if(named.some(m=>m.in_stock>0))return null
 const hits=named.length?named:[]
 // The generic and strength we need: from the stocked medicine the doctor named, else from what they typed.
 const base=hits[0];const g=base?gen(base):medKey(want);const st=strength(want)||(base?strength((base.strength||'')+' '+base.name):'');if(!g)return null
 const subs=stock.filter(m=>m.in_stock>0&&!hits.includes(m)&&gen(m)===g&&(!st||!strength((m.strength||'')+' '+m.name)||strength((m.strength||'')+' '+m.name)===st)).sort((a,b)=>b.in_stock-a.in_stock).slice(0,3)
 const what=base?label(base):want
 if(!base&&subs.length)return {message:`${want} is not stocked under that name. Same generic${st?' and strength':''} in stock: ${subs.map(s=>`${label(s)} (${s.in_stock})`).join(', ')}.`,substitutes:subs.map(s=>({id:s.id,name:label(s),in_stock:s.in_stock}))}
 if(subs.length)return {message:`${what} is out of stock in the pharmacy. In stock with the same generic${st?' and strength':''}: ${subs.map(s=>`${label(s)} (${s.in_stock})`).join(', ')}.`,substitutes:subs.map(s=>({id:s.id,name:label(s),in_stock:s.in_stock}))}
 return {message:base?`${what} is out of stock in the pharmacy and there is no in-stock substitute.`:`${what} is not stocked in the pharmacy; the patient may need to buy it outside.`,substitutes:[]}}
