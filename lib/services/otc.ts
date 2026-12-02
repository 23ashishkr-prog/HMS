/** Over-the-counter sale to a walk-in customer (no prescription, no UHID). Stock comes out first-expiry-first-out;
 *  prices include GST at each medicine's rate, split equally into CGST and SGST. The result is a GST bill / receipt
 *  with the payment mode. Prescription-only medicines are the pharmacist's call: the screen reminds them. */
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib'
import {Ctx,Db,HttpError,audit,nextCounter,opt,required,requireRole,uhidPrefix} from './core'
import {takeStock,wholeQty} from './pharmacy'
const r2=(n:number)=>Math.round(n*100)/100
const MODES=['cash','upi','card','netbanking','other']
export async function otcSale(db:Db,ctx:Ctx,b:any){requireRole(ctx,['pharmacy','admin']);const name=required(b.customerName,'Customer name').slice(0,120);const mobile=opt(b.customerMobile)
 if(mobile&&!/^(\+?91)?[6-9]\d{9}$/.test(mobile.replace(/[\s-]/g,'')))throw new HttpError(400,'Mobile should be a 10-digit number.')
 const gstin=opt(b.buyerGstin)?.toUpperCase()||null;if(gstin&&!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin))throw new HttpError(400,'Buyer GSTIN format is invalid.')
 const mode=String(b.paymentMode||'');if(!MODES.includes(mode))throw new HttpError(400,'Choose how the customer paid (cash / UPI / card / net banking / other).')
 const lines=(Array.isArray(b.lines)?b.lines:[]).filter((l:any)=>l&&l.medicineId);if(!lines.length)throw new HttpError(400,'Add at least one medicine.');if(lines.length>50)throw new HttpError(400,'At most 50 lines per sale.')
 // A hospital without a GSTIN cannot charge GST: the sale is a plain receipt with no tax.
 const registered=!!(await db.query('select gstin from hospitals where id=$1',[ctx.hospitalId])).rows[0]?.gstin
 const items:any[]=[];let taxable=0,cgst=0,sgst=0,total=0
 for(const l of lines){const m=(await db.query('select id,name,strength,form,unit_price::float price,gst_rate::float rate,hsn_code from medicines where id=$1 and hospital_id=$2 and active',[l.medicineId,ctx.hospitalId])).rows[0];if(!m)throw new HttpError(404,'Medicine not found.')
  const qty=wholeQty(l.quantity);if(!(m.price>0))throw new HttpError(409,`${m.name} has no price. Set it in the medicine list first.`)
  const took=await takeStock(db,ctx,m,qty);const amount=r2(m.price*qty);const rate=registered?m.rate:0;const tx=r2(amount-amount*100/(100+rate));const half=Math.floor(Math.round(tx*100)/2)/100;const tax=r2(half*2)
  items.push({medicineId:m.id,name:[m.name,m.strength,m.form].filter(Boolean).join(' '),hsn:m.hsn_code,rate,quantity:qty,unitPrice:m.price,amount,taxable:r2(amount-tax),cgst:half,sgst:half,batches:took})
  taxable=r2(taxable+amount-tax);cgst=r2(cgst+half);sgst=r2(sgst+half);total=r2(total+amount)}
 const y=new Date().getFullYear().toString();const no=`${await uhidPrefix(db,ctx.hospitalId)}/OTC/${y}/${String(await nextCounter(db,ctx.hospitalId,'otc_sale',y)).padStart(6,'0')}`
 const r=(await db.query('insert into otc_sales(hospital_id,sale_no,customer_name,customer_mobile,buyer_gstin,items,taxable,cgst,sgst,total,payment_mode,reference,sold_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *',[ctx.hospitalId,no,name,mobile,gstin,JSON.stringify(items),taxable,cgst,sgst,total,mode,opt(b.reference),ctx.userId])).rows[0]
 await audit(db,ctx,'otc_sale','otc_sale',r.id,{saleNo:no,total,mode,lines:items.length});return r}
export async function listOtcSales(db:Db,ctx:Ctx,day?:string|null){requireRole(ctx,['pharmacy','admin','billing']);const d=day&&/^\d{4}-\d{2}-\d{2}$/.test(day)?day:null
 return (await db.query(`select s.*,u.full_name sold_by_name from otc_sales s join users u on u.id=s.sold_by where s.hospital_id=$1 and ($2::date is null or (s.created_at at time zone 'Asia/Kolkata')::date=$2::date) order by s.created_at desc limit 200`,[ctx.hospitalId,d])).rows}
const ascii=(s:any)=>String(s??'').replace(/₹/g,'Rs.').replace(/[–—]/g,'-').replace(/µ/g,'u').replace(/[^\x20-\x7E]/g,'')
const inr=(n:number)=>'Rs. '+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
/** The customer's bill: TAX INVOICE when the hospital has a GSTIN, else a receipt. */
export async function otcPdf(db:Db,ctx:Ctx,id:string):Promise<Uint8Array>{requireRole(ctx,['pharmacy','admin','billing']);const s=(await db.query('select s.*,h.name hospital_name,h.address,h.gstin,u.full_name sold_by_name from otc_sales s join hospitals h on h.id=s.hospital_id join users u on u.id=s.sold_by where s.id=$1 and s.hospital_id=$2',[id,ctx.hospitalId])).rows[0];if(!s)throw new HttpError(404,'Sale not found.')
 const doc=await PDFDocument.create();doc.setTitle('Pharmacy bill '+s.sale_no);let page=doc.addPage([420,595]);const f=await doc.embedFont(StandardFonts.Helvetica),fb=await doc.embedFont(StandardFonts.HelveticaBold);const grey=rgb(.38,.4,.45);let y=560
 const t=(x:any,xx:number,yy:number,o:{size?:number;bold?:boolean;right?:boolean;max?:number;color?:any}={})=>{let txt=ascii(x);const sz=o.size||9,fo=o.bold?fb:f;if(o.max)while(txt.length>1&&fo.widthOfTextAtSize(txt,sz)>o.max)txt=txt.slice(0,-2)+'.';page.drawText(txt,{x:o.right?xx-fo.widthOfTextAtSize(txt,sz):xx,y:yy,size:sz,font:fo,color:o.color||rgb(.12,.13,.16)})}
 t(s.hospital_name+' - Pharmacy',24,y,{size:13,bold:true,max:250});t(s.gstin?'TAX INVOICE':'RECEIPT',396,y,{size:11,bold:true,right:true});y-=14;t(s.address||'',24,y,{size:8,color:grey,max:250});t('GSTIN: '+(s.gstin||'Not registered'),396,y,{size:8,color:grey,right:true});y-=22
 const ist=new Date(new Date(s.created_at).getTime()+330*60000).toISOString().slice(0,16).replace('T',' ');t('Bill no. '+s.sale_no,24,y,{bold:true});t(ist+' IST',396,y,{right:true});y-=13;t('Customer: '+s.customer_name+(s.customer_mobile?'  '+s.customer_mobile:'')+(s.buyer_gstin?'  GSTIN '+s.buyer_gstin:''),24,y,{max:372});y-=20
 t('Item',24,y,{bold:true,size:8});t('HSN',190,y,{bold:true,size:8});t('Qty',250,y,{bold:true,size:8,right:true});t('GST',262,y,{bold:true,size:8});t('Amount',396,y,{bold:true,size:8,right:true});y-=14
 for(const it of s.items as any[]){if(y<120){page=doc.addPage([420,595]);y=560}t(it.name,24,y,{max:160});t(it.hsn||'',190,y);t(it.quantity,250,y,{right:true});t(it.rate+'%',262,y);t(inr(it.amount),396,y,{right:true});y-=11;const bt=(it.batches||[]).map((b:any)=>`${b.batchNo} exp ${b.expiry} x${b.qty}`).join(', ');if(bt){t('Batch '+bt,30,y,{size:7,color:grey,max:360});y-=11}}
 y-=6;const row=(l:string,v:string,b=false)=>{t(l,250,y,{bold:b});t(v,396,y,{right:true,bold:b});y-=13};row('Taxable value',inr(Number(s.taxable)));if(s.gstin){row('CGST (included)',inr(Number(s.cgst)));row('SGST (included)',inr(Number(s.sgst)))};row('Total',inr(Number(s.total)),true);row('Paid by '+String(s.payment_mode).toUpperCase(),inr(Number(s.total)))
 t('Sold by '+s.sold_by_name+(s.reference?' · Ref '+s.reference:''),24,40,{size:7.5,color:grey,max:372});t('Prices include GST. Computer-generated bill; no signature required.',24,28,{size:7.5,color:grey});return doc.save()}
