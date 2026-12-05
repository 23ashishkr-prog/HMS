/** Country settings for a hospital (and for visitors on the public pages): currency, number and date format,
 *  tax wording, phone code, and whether India-only features (GST returns, ABDM/ABHA, PM-JAY, Aadhaar,
 *  Indian languages) are shown. A hospital's country is picked at sign-up from the visitor's IP and can be changed.
 *  Plan prices stay in INR in the database and are converted for display (see lib/fx). */
export type Region={country:string;name:string;currency:string;locale:string;timeZone:string
 taxId:string;taxIdHint:string;taxName:string;phoneCode:string;phoneHint:string;india:boolean;priceScale:number|null}

/** Country → [name, currency, calling code, tax registration name, sales-tax name, time zone, default-price scale from INR].
 *  Any country not listed still works: US-style English, USD, international phone numbers, a generic "Tax ID". */
const C:Record<string,[string,string,string,string,string,string,number|null]>={
 IN:['India','INR','91','GSTIN','GST','Asia/Kolkata',1],
 AE:['United Arab Emirates','AED','971','TRN','VAT','Asia/Dubai',0.3],SA:['Saudi Arabia','SAR','966','VAT number','VAT','Asia/Riyadh',0.3],QA:['Qatar','QAR','974','Tax number','Tax','Asia/Qatar',0.3],
 KW:['Kuwait','KWD','965','Tax number','Tax','Asia/Kuwait',0.025],BH:['Bahrain','BHD','973','VAT number','VAT','Asia/Bahrain',0.03],OM:['Oman','OMR','968','VAT number','VAT','Asia/Muscat',0.03],
 US:['United States','USD','1','EIN','Sales tax','America/New_York',0.25],CA:['Canada','CAD','1','Business number','GST/HST','America/Toronto',0.3],MX:['Mexico','MXN','52','RFC','IVA','America/Mexico_City',1.2],
 BR:['Brazil','BRL','55','CNPJ','Tax','America/Sao_Paulo',0.35],AR:['Argentina','ARS','54','CUIT','IVA','America/Argentina/Buenos_Aires',null],CL:['Chile','CLP','56','RUT','IVA','America/Santiago',null],CO:['Colombia','COP','57','NIT','IVA','America/Bogota',null],
 GB:['United Kingdom','GBP','44','VAT number','VAT','Europe/London',0.2],IE:['Ireland','EUR','353','VAT number','VAT','Europe/Dublin',0.22],DE:['Germany','EUR','49','USt-IdNr.','VAT','Europe/Berlin',0.22],FR:['France','EUR','33','TVA number','VAT','Europe/Paris',0.22],
 ES:['Spain','EUR','34','NIF','VAT','Europe/Madrid',0.2],IT:['Italy','EUR','39','Partita IVA','VAT','Europe/Rome',0.2],NL:['Netherlands','EUR','31','BTW number','VAT','Europe/Amsterdam',0.22],BE:['Belgium','EUR','32','VAT number','VAT','Europe/Brussels',0.22],
 PT:['Portugal','EUR','351','NIF','VAT','Europe/Lisbon',0.18],CH:['Switzerland','CHF','41','UID','VAT','Europe/Zurich',0.25],AT:['Austria','EUR','43','UID','VAT','Europe/Vienna',0.22],SE:['Sweden','SEK','46','VAT number','VAT','Europe/Stockholm',2.4],
 NO:['Norway','NOK','47','Org. number','VAT','Europe/Oslo',2.4],DK:['Denmark','DKK','45','CVR','VAT','Europe/Copenhagen',1.6],FI:['Finland','EUR','358','VAT number','VAT','Europe/Helsinki',0.22],PL:['Poland','PLN','48','NIP','VAT','Europe/Warsaw',0.9],
 TR:['Türkiye','TRY','90','Tax number','KDV','Europe/Istanbul',null],IL:['Israel','ILS','972','Business number','VAT','Asia/Jerusalem',0.8],EG:['Egypt','EGP','20','Tax number','VAT','Africa/Cairo',3],
 ZA:['South Africa','ZAR','27','VAT number','VAT','Africa/Johannesburg',1.5],NG:['Nigeria','NGN','234','TIN','VAT','Africa/Lagos',null],KE:['Kenya','KES','254','KRA PIN','VAT','Africa/Nairobi',10],
 AU:['Australia','AUD','61','ABN','GST','Australia/Sydney',0.35],NZ:['New Zealand','NZD','64','NZBN','GST','Pacific/Auckland',0.35],SG:['Singapore','SGD','65','GST reg. no.','GST','Asia/Singapore',0.3],
 MY:['Malaysia','MYR','60','SST number','SST','Asia/Kuala_Lumpur',0.6],ID:['Indonesia','IDR','62','NPWP','PPN','Asia/Jakarta',null],PH:['Philippines','PHP','63','TIN','VAT','Asia/Manila',3],TH:['Thailand','THB','66','Tax ID','VAT','Asia/Bangkok',4],
 VN:['Vietnam','VND','84','Tax code','VAT','Asia/Ho_Chi_Minh',null],JP:['Japan','JPY','81','Corporate number','Consumption tax','Asia/Tokyo',30],KR:['South Korea','KRW','82','Business reg. no.','VAT','Asia/Seoul',null],
 HK:['Hong Kong','HKD','852','BR number','Tax','Asia/Hong_Kong',2],CN:['China','CNY','86','USCC','VAT','Asia/Shanghai',1.5],BD:['Bangladesh','BDT','880','BIN','VAT','Asia/Dhaka',1.2],
 LK:['Sri Lanka','LKR','94','TIN','VAT','Asia/Colombo',3],NP:['Nepal','NPR','977','PAN','VAT','Asia/Kathmandu',1.4],PK:['Pakistan','PKR','92','NTN','Sales tax','Asia/Karachi',3],
}
const HINT:Record<string,[string,string]>={IN:['15 characters, e.g. 27ABCDE1234F1Z5','98765 43210'],AE:['15-digit VAT registration number','50 123 4567'],US:['e.g. 12-3456789','(555) 123-4567'],GB:['e.g. GB123456789','7700 900123']}
function build(code:string):Region{const c=C[code];if(!c){const R=build('US');return {...R,country:code,name:code,locale:'en-'+code,taxId:'Tax ID',taxName:'Tax',phoneCode:'',priceScale:null}}
 const [name,currency,cc,taxId,taxName,timeZone,priceScale]=c;const h=HINT[code]||['','']
 return {country:code,name,currency,locale:'en-'+code,timeZone,taxId,taxIdHint:h[0],taxName,phoneCode:'+'+cc,phoneHint:h[1],india:code==='IN',priceScale}}
export const REGIONS:Record<string,Region>=Object.fromEntries(Object.keys(C).map(k=>[k,build(k)]))
export const COUNTRY_CODES=Object.keys(REGIONS)

/** Upper-case ISO code; "UK" is accepted for GB. */
const alias=(country?:string|null)=>{const c=String(country||'').trim().toUpperCase();return c==='UK'?'GB':c}
/** Any ISO country: the listed ones with their own settings, the rest with US-style defaults. */
export function regionFor(country?:string|null):Region{const c=alias(country);if(!/^[A-Z]{2}$/.test(c))return REGIONS.IN;return REGIONS[c]||build(c)}
/** Stored hospital country: a valid two-letter ISO code (India when missing). */
export function normCountry(country?:string|null):string{const c=alias(country);return /^[A-Z]{2}$/.test(c)&&c!=='XX'?c:'IN'}
/** The local currency for a country (USD when unknown). */
export function currencyOf(country?:string|null){return regionFor(country).currency}

/** The current screen's region (the signed-in hospital's, or the visitor's on public pages). Server code passes a region explicitly. */
let current:Region=REGIONS.IN
export function setRegion(country?:string|null){current=regionFor(country);return current}
export function region(){return current}

/** Money in the region's currency, e.g. ₹1,250.00 · AED 1,250.00 · $1,250.00 */
export function money(n:unknown,r:Region=current){const v=Number(n||0);try{return new Intl.NumberFormat(r.locale,{style:'currency',currency:r.currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(v)}catch{return r.currency+' '+v.toFixed(2)}}
/** Currency symbol on its own, for "Amount (₹)" style labels. */
export function currencySymbol(r:Region=current){try{return new Intl.NumberFormat(r.locale,{style:'currency',currency:r.currency}).formatToParts(0).find(p=>p.type==='currency')?.value||r.currency}catch{return r.currency}}
/** A default price written in rupees, scaled and rounded for the region (consultation ₹500 → AED 150 / $125). */
export function localPrice(inr:number,r:Region=current,perInr?:number|null){if(r.india)return inr;const k=r.priceScale??(perInr&&perInr>0?perInr*6:0.25);const v=inr*k;return v>=1000?Math.round(v/50)*50:v>=100?Math.round(v/5)*5:Math.round(v)}

/** Country from the edge headers the hosting adds (Vercel, Cloudflare), or null. */
export function geoCountry(h:{get(k:string):string|null}){for(const k of ['x-vercel-ip-country','cf-ipcountry','x-country-code']){const v=(h.get(k)||'').trim().toUpperCase();if(/^[A-Z]{2}$/.test(v)&&v!=='XX')return v}return null}

/** Mobile number rules per country. Any number typed in international form (+44…) is accepted everywhere. */
const MOBILE:Record<string,{cc:string;re:RegExp;strip:RegExp;msg:string}>={
 IN:{cc:'91',re:/^[6-9]\d{9}$/,strip:/^(?:0091|091|91|0)(?=[6-9]\d{9}$)/,msg:'a valid 10-digit Indian number (starts with 6-9)'},
 AE:{cc:'971',re:/^5\d{8}$/,strip:/^(?:00971|971|0)(?=5\d{8}$)/,msg:'a valid UAE mobile number (05X XXX XXXX)'},
 US:{cc:'1',re:/^[2-9]\d{2}[2-9]\d{6}$/,strip:/^(?:001|1)(?=[2-9]\d{9}$)/,msg:'a valid 10-digit US number'},
}
/** "+<country code><number>" for a mobile typed the local way or in international form; null when it is not valid. */
export function phoneE164(v:unknown,country?:string|null):string|null{const raw=String(v??'').trim();if(!raw)return null;const c=normCountry(country);const m=MOBILE[c]
 if(m){const d=raw.replace(/\D/g,'').replace(m.strip,'');if(m.re.test(d))return '+'+m.cc+d}
 else if(!/^(\+|00)/.test(raw)){const cc=(C[c]?.[2])||'';const d=raw.replace(/\D/g,'').replace(/^0/,'');if(cc&&/^\d{6,12}$/.test(d))return '+'+cc+(d.startsWith(cc)&&d.length>cc.length+7?d.slice(cc.length):d)}
 // International form for a number from another country (a visitor, a relative abroad).
 if(/^(\+|00)/.test(raw)){const i=raw.replace(/\D/g,'').replace(/^00/,'');if(/^[1-9]\d{7,14}$/.test(i))return '+'+i}
 return null}
export function phoneRule(country?:string|null){return MOBILE[normCountry(country)]?.msg||'a valid mobile number'}
