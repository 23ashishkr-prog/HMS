/** Lab result parameters: per-test analytes with units, reference ranges, critical limits and plausibility limits.
 *  Defaults are keyed by the catalogue code (setup.ts seeds CBC, FBS, LFT, …); an admin can override a test's list
 *  through service_catalog.lab_params. Qualitative tests (Dengue NS1, Widal, smear) have no template: free text. */
import {HttpError} from './core'
export type LabParam={k:string;name:string;unit:string;lo?:number|null;hi?:number|null;clo?:number|null;chi?:number|null;min:number;max:number;alias?:string}
export type LabValueIn={k:string;name:string;value:number;unit:string;lo:number|null;hi:number|null;flag:'normal'|'low'|'high'|'critical_low'|'critical_high'}
const P=(k:string,name:string,unit:string,lo:number|null,hi:number|null,min:number,max:number,clo:number|null=null,chi:number|null=null,alias=''):LabParam=>({k,name,unit,lo,hi,clo,chi,min,max,alias})
export const DEFAULT_PARAMS:Record<string,LabParam[]>={
 CBC:[P('hb','Haemoglobin','g/dL',12,17,1,25,7,20,'hb|hgb|ha?emoglobin'),P('tlc','Total leucocyte count','/µL',4000,11000,100,200000,2000,30000,'tlc|wbc|total (leu|leuco)cyte'),P('plt','Platelets','lakh/µL',1.5,4.5,0.01,20,0.2,10,'plt|platelets?')],
 FBS:[P('glu','Glucose (fasting)','mg/dL',70,100,10,1500,40,450,'glucose|fbs|sugar')],
 PPBS:[P('glu','Glucose (post-prandial)','mg/dL',70,140,10,1500,40,450,'glucose|ppbs|sugar')],
 HBA1C:[P('a1c','HbA1c','%',4,5.6,2,20,null,null,'hba1c|a1c')],
 LFT:[P('bil','Bilirubin (total)','mg/dL',0.3,1.2,0,50,null,15,'(total )?bilirubin|t\\.? ?bil'),P('alt','ALT (SGPT)','U/L',7,56,0,10000,null,1000,'sgpt|alt'),P('ast','AST (SGOT)','U/L',10,40,0,10000,null,1000,'sgot|ast'),P('alp','Alkaline phosphatase','U/L',44,147,0,5000,null,null,'alp|alkaline phosphatase')],
 KFT:[P('urea','Urea','mg/dL',15,40,1,500,null,200,'urea|bun'),P('cr','Creatinine','mg/dL',0.6,1.3,0.1,30,null,7,'creat(inine)?|cr'),P('na','Sodium','mmol/L',135,145,90,200,120,160,'sodium|na'),P('k','Potassium','mmol/L',3.5,5.1,1,12,2.5,6.5,'potassium|k')],
 LIPID:[P('chol','Total cholesterol','mg/dL',null,200,30,1000,null,null,'(total )?cholesterol|tc'),P('tg','Triglycerides','mg/dL',null,150,10,5000,null,1000,'triglycerides?|tg'),P('hdl','HDL','mg/dL',40,null,5,200,null,null,'hdl'),P('ldl','LDL','mg/dL',null,100,5,800,null,null,'ldl')],
 TSH:[P('tsh','TSH','mIU/L',0.4,4,0,500,null,null,'tsh')],
}
/** The parameters for a test: the admin's list when set, else the default for its code, else none (free text). */
export function paramsFor(s:{code?:string|null;lab_params?:any}|null|undefined):LabParam[]{if(!s)return [];const own=Array.isArray(s.lab_params)?s.lab_params:null;if(own&&own.length)return own as LabParam[];return DEFAULT_PARAMS[String(s.code||'').toUpperCase()]||[]}
const n=(v:any)=>v===null||v===undefined||v===''?null:Number(v)
export function flagOf(p:LabParam,v:number):LabValueIn['flag']{if(p.clo!=null&&v<p.clo)return 'critical_low';if(p.chi!=null&&v>p.chi)return 'critical_high';if(p.lo!=null&&v<p.lo)return 'low';if(p.hi!=null&&v>p.hi)return 'high';return 'normal'}
/** Check one value: it must be a number inside what is physically possible for that analyte. */
export function checkValue(p:LabParam,raw:any):LabValueIn{let v=typeof raw==='number'?raw:typeof raw==='string'&&raw.trim()!==''?Number(raw.replace(/,/g,'')):NaN
 if(!Number.isFinite(v))throw new HttpError(400,`${p.name} must be a number.`)
 // Counts reported in lakh/µL are often typed per µL (Platelets 92,000): convert when that puts the value in range.
 if(v>p.max&&/^lakh/i.test(p.unit)&&v/1e5>=p.min&&v/1e5<=p.max)v=v/1e5
 // …and white counts are often typed in thousands (TLC 11.2 = 11,200 /µL).
 if(v<p.min&&/^\/µL$/.test(p.unit)&&v*1000>=p.min&&v*1000<=p.max)v=v*1000
 if(v<p.min||v>p.max)throw new HttpError(400,`${p.name} ${v} ${p.unit} is not possible (allowed ${p.min}–${p.max} ${p.unit}). Check the value.`)
 return {k:p.k,name:p.name,value:Math.round(v*1000)/1000,unit:p.unit,lo:n(p.lo),hi:n(p.hi),flag:flagOf(p,v)}}
/** Pick values out of a typed result ("Hb 6.2; TLC 11,200; Platelets 2.4") for the test's parameters. */
export function parseValues(params:LabParam[],text:string):LabValueIn[]{const out:LabValueIn[]=[];const parts=String(text||'').split(/[;\n]|,(?!\d{3})/)
 for(const p of params){if(!p.alias)continue;const re=new RegExp('(?:^|[^a-z])(?:'+p.alias+')(?![a-z])','i');for(const part of parts){const m=part.match(re);if(!m)continue;const after=part.slice((m.index||0)+m[0].length);const num=after.match(/^[\s:=\-]*(-?\d[\d,]*\.?\d*)/);if(!num)continue;out.push(checkValue(p,num[1]));break}}
 return out}
const FLAG_WORD:Record<string,string>={low:'L',high:'H',critical_low:'LL critical',critical_high:'HH critical'}
export function valuesText(vals:LabValueIn[]){return vals.map(v=>`${v.name} ${v.value} ${v.unit}${v.flag!=='normal'?' ('+FLAG_WORD[v.flag]+')':''}`).join('; ')}
export const isCritical=(vals:LabValueIn[])=>vals.some(v=>v.flag.startsWith('critical'))
/** Validate an admin-edited parameter list. */
export function cleanParams(list:any):LabParam[]{if(!Array.isArray(list))throw new HttpError(400,'Lab parameters must be a list.');if(list.length>40)throw new HttpError(400,'At most 40 parameters per test.')
 return list.map((x:any,i:number)=>{const name=String(x?.name||'').trim();if(!name)throw new HttpError(400,`Parameter ${i+1}: name is required.`);const k=String(x?.k||name).toLowerCase().replace(/[^a-z0-9]+/g,'_').slice(0,30)
  const nums=['lo','hi','clo','chi','min','max'].map(f=>{const v=n(x?.[f]);if(v!==null&&!Number.isFinite(v))throw new HttpError(400,`${name}: ${f} must be a number.`);return v})
  const [lo,hi,clo,chi,min,max]=nums;if(lo!=null&&hi!=null&&lo>hi)throw new HttpError(400,`${name}: low limit is above the high limit.`)
  return {k,name:name.slice(0,60),unit:String(x?.unit||'').slice(0,20),lo,hi,clo,chi,min:min??-1e9,max:max??1e9,alias:String(x?.alias||name).toLowerCase().replace(/[^a-z0-9 |]/g,'').replace(/^\|+|\|+$/g,'').slice(0,120)}})}
