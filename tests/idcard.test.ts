import {test} from 'node:test';import assert from 'node:assert/strict'
import {gzipSync} from 'zlib'
import {freshDb,tenant} from './helpers'
import {readIdImages,cleanCard,maskedId} from '../lib/services/idscan'
import {registerIdScan,quickRegister,selfServiceSettings} from '../lib/services/selfservice'
// Patient QR form: ID card photos (front, back or one page) are read by AI, local language comes back in English,
// and only the last 4 digits of the ID number are ever returned or stored.
const JPG='data:image/jpeg;base64,'+Buffer.from('fake-jpeg').toString('base64')
const fakeAi=(out:any,seen:any[]=[])=>async(m:any[],o:any)=>{seen.push({m,o});return {text:JSON.stringify(out)}}

test('ID card: Hindi card comes back in English with only the last 4 digits',async()=>{const seen:any[]=[]
 const r=await readIdImages([JPG,JPG],'aadhaar',fakeAi({docType:'aadhaar',fullName:'Sunita Devi S/O Ram Lal',gender:'FEMALE',dob:'15/08/1975',address:'House 12, Gandhi Nagar',city:'Patna',state:'Bihar',pincode:'800 001',idNumber:'1234 5678 9012',language:'Hindi'},seen))
 assert.equal(r.fullName,'Sunita Devi');assert.equal(r.gender,'Female');assert.equal(r.dob,'1975-08-15');assert.equal(r.pincode,'800001');assert.equal(r.idLast4,'9012');assert.equal(r.language,'Hindi');assert.equal(r.docName,'Aadhaar card')
 assert.ok(!JSON.stringify(r).includes('12345678'),'full Aadhaar number never returned')
 const user=seen[0].m[1].content;assert.equal(user.filter((x:any)=>x.type==='image_url').length,2,'front and back sent together');assert.equal(seen[0].o.json,true)
 assert.match(seen[0].m[0].content,/transliterate/i)})
test('ID card: bad photos and unreadable answers are refused',async()=>{
 await assert.rejects(readIdImages([],'aadhaar',fakeAi({})),(e:any)=>e.status===400)
 await assert.rejects(readIdImages(['data:text/html;base64,AAAA'],'aadhaar',fakeAi({})),(e:any)=>e.status===400)
 await assert.rejects(readIdImages([JPG,JPG,JPG,JPG],'',fakeAi({})),(e:any)=>e.status===400)
 await assert.rejects(readIdImages([JPG],'',async()=>({text:'sorry, no'})),(e:any)=>e.status===422)})
test('ID card: tidy fields and masked storage form',()=>{
 const c=cleanCard({fullName:'राम',gender:'x',dob:'2999-01-01',yearOfBirth:'1980',idNumber:'AB12'},'pan')
 assert.equal(c.gender,undefined);assert.equal(c.dob,undefined);assert.ok((c.ageYears||0)>=40);assert.equal(c.docType,'pan');assert.equal(c.idLast4,'AB12')
 assert.equal(maskedId('aadhaar','9012'),'XXXX-XXXX-9012');assert.equal(maskedId('pan','1234F'),'XXXX234F');assert.equal(maskedId('aadhaar','12'),null)})

async function setup(){const db=await freshDb();const t=await tenant(db,'ID Reg');await t.mk('doctor','Dr ID')
 const h=(await db.query('select code,checkin_key from hospitals where id=$1',[t.h.hospitalId])).rows[0];await selfServiceSettings(db,t.admin,{selfCheckin:true});return {db,...t,code:h.code,key:h.checkin_key}}
test('QR form: reads the card for a mobile, limits repeats, and reads the Aadhaar QR without AI',async()=>{const s=await setup()
 await assert.rejects(registerIdScan(s.db,s.code,s.key,{images:[JPG]},fakeAi({})),(e:any)=>e.status===400,'mobile first')
 await assert.rejects(registerIdScan(s.db,s.code,'wrong',{mobile:'9876522222',images:[JPG]},fakeAi({})),(e:any)=>e.status===404)
 const r:any=await registerIdScan(s.db,s.code,s.key,{mobile:'9876522222',docType:'aadhaar',images:[JPG]},fakeAi({fullName:'Ravi Kumar',gender:'Male',idNumber:'999988887777'}))
 assert.equal(r.fullName,'Ravi Kumar');assert.equal(r.idLast4,'7777')
 for(let i=0;i<5;i++)await registerIdScan(s.db,s.code,s.key,{mobile:'9876522222',images:[JPG]},fakeAi({fullName:'Ravi Kumar'}))
 await assert.rejects(registerIdScan(s.db,s.code,s.key,{mobile:'9876522222',images:[JPG]},fakeAi({})),(e:any)=>e.status===429)
 const f=['V2','3','777720201231123456789','Asha Verma','15-08-1990','F','W/O Raj','Pune','Near Temple','12B','Kothrud','411038','Kothrud','Maharashtra','MG Road','Haveli','Pune',''];const buf=gzipSync(Buffer.concat(f.map(x=>Buffer.concat([Buffer.from(x,'latin1'),Buffer.from([255])]))))
 const q:any=await registerIdScan(s.db,s.code,s.key,{mobile:'9876533333',qr:BigInt('0x'+buf.toString('hex')).toString()},async()=>{throw new Error('AI must not be called')})
 assert.equal(q.fullName,'Asha Verma');assert.equal(q.pincode,'411038');assert.equal(q.docType,'aadhaar')
 const logged=(await s.db.query('select * from id_scan_log')).rows;assert.ok(logged.every((x:any)=>!('image' in x)),'no photos kept')})
test('QR form: a new patient is saved with the address and a masked ID number',async()=>{const s=await setup()
 const r:any=await quickRegister(s.db,s.code,s.key,{mobile:'9876544444',name:'Sunita Devi',gender:'Female',dob:'1975-08-15',reason:'Fever',address:'House 12, Gandhi Nagar',city:'Patna',state:'Bihar',pincode:'800001',idType:'aadhaar',idLast4:'9012',doctorId:'any'})
 assert.equal(r.newPatient,true)
 const p=(await s.db.query("select address,city,state,pincode,id_proof_type,id_proof_number,date_of_birth from patients where mobile='+919876544444'")).rows[0]
 assert.equal(p.address,'House 12, Gandhi Nagar');assert.equal(p.city,'Patna');assert.equal(p.pincode,'800001');assert.equal(p.id_proof_type,'Aadhaar card');assert.equal(p.id_proof_number,'XXXX-XXXX-9012')})
