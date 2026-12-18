/** General store: consumables, linen, stationery, housekeeping and other non-medicine items (medicines stay in Pharmacy).
 *  Stock is the sum of movements: receipts and returns add, issues take away, adjustments correct a count. */
import {Ctx,Db,HttpError,audit,num,opt,required,requireRole,today} from './core'
import {insertExpense,period} from './accounts'

const VIEW=['admin','pharmacy','nurse'] as const
const EDIT=['admin','pharmacy'] as const
export const STORE_CATEGORIES=['consumable','surgical','linen','stationery','housekeeping','kitchen','maintenance','other'] as const
const r2=(n:number)=>Math.round(n*100)/100
const DAY=/^\d{4}-\d{2}-\d{2}$/

export async function listItems(db:Db,ctx:Ctx,q:{all?:boolean}={}){requireRole(ctx,[...VIEW])
 const rows=(await db.query(`select i.*,coalesce(sum(m.qty),0)::float stock,
   (select sum(qty*unit_cost)/nullif(sum(qty),0) from store_moves r where r.item_id=i.id and r.kind='receive' and r.unit_cost is not null)::float avg_cost,
   (select min(expiry_date) from store_moves r where r.item_id=i.id and r.kind='receive' and r.expiry_date>=$2::date) next_expiry,
   max(m.created_at) last_move
  from store_items i left join store_moves m on m.item_id=i.id where i.hospital_id=$1 and ($3 or i.active) group by i.id order by i.active desc,lower(i.name)`,[ctx.hospitalId,today(),!!q.all])).rows
 const soon=new Date(Date.now()+60*86400e3).toISOString().slice(0,10)
 const items=rows.map((i:any)=>{const exp=i.next_expiry?(i.next_expiry instanceof Date?i.next_expiry.toISOString():String(i.next_expiry)).slice(0,10):null
  return {...i,next_expiry:exp,value:i.avg_cost?r2(i.stock*i.avg_cost):null,low:i.active&&i.stock<=Number(i.reorder_level),expiringSoon:!!exp&&exp<=soon&&i.stock>0}})
 const suppliers=(await db.query('select id,name from suppliers where hospital_id=$1 order by name',[ctx.hospitalId]).catch(()=>({rows:[]}))).rows
 return {items,suppliers,categories:STORE_CATEGORIES,totals:{items:items.filter(i=>i.active).length,low:items.filter(i=>i.low).length,value:r2(items.reduce((s,i)=>s+(i.value||0),0))}}}

export async function saveItem(db:Db,ctx:Ctx,b:any){requireRole(ctx,[...EDIT])
 const name=required(b.name,'Item name').slice(0,120);const cat=(STORE_CATEGORIES as readonly string[]).includes(b.category)?b.category:'consumable'
 const v=[opt(b.code)?.slice(0,40)??null,name,cat,(opt(b.unit)||'pcs').slice(0,20),num(b.reorderLevel,'Reorder level',{max:1e7})??0,opt(b.location)?.slice(0,80)??null,b.active===undefined?true:!!b.active]
 try{const r=b.id?(await db.query('update store_items set code=$3,name=$4,category=$5,unit=$6,reorder_level=$7,location=$8,active=$9 where id=$1 and hospital_id=$2 returning *',[b.id,ctx.hospitalId,...v])).rows[0]
  :(await db.query('insert into store_items(hospital_id,code,name,category,unit,reorder_level,location,active) values($1,$2,$3,$4,$5,$6,$7,$8) returning *',[ctx.hospitalId,...v])).rows[0]
  if(!r)throw new HttpError(404,'Item not found.');await audit(db,ctx,b.id?'store_item_update':'store_item_add','store_item',r.id,{name});return r}
 catch(e:any){if(e?.code==='23505')throw new HttpError(409,name+' is already in the store list.');throw e}}

/** Receive, issue, return or adjust. Issues need a department and cannot take stock below zero.
 *  A receipt with bookExpense and a unit cost is also entered in Accounts. */
export async function moveStock(db:Db,ctx:Ctx,b:any){requireRole(ctx,[...EDIT])
 const item=(await db.query('select * from store_items where id=$1 and hospital_id=$2',[required(b.itemId,'Item'),ctx.hospitalId])).rows[0];if(!item)throw new HttpError(404,'Item not found.')
 const kind=['receive','issue','return','adjust'].includes(b.kind)?b.kind:null;if(!kind)throw new HttpError(400,'Choose receive, issue, return or adjust.')
 let qty=Number(b.qty);if(!Number.isFinite(qty)||qty===0||Math.abs(qty)>1e7)throw new HttpError(400,'Enter a quantity.')
 if(kind!=='adjust'){if(qty<0)throw new HttpError(400,'Quantity must be more than zero.');if(kind==='issue')qty=-qty}
 const department=opt(b.department)?.slice(0,80)??null;if(['issue','return'].includes(kind)&&!department)throw new HttpError(400,'Which department?')
 const note=opt(b.note)?.slice(0,300)??null;if(kind==='adjust'&&!note)throw new HttpError(400,'Say why the count is being adjusted.')
 const stock=Number((await db.query('select coalesce(sum(qty),0)::float s from store_moves where item_id=$1',[item.id])).rows[0].s)
 if(stock+qty<-0.0001)throw new HttpError(409,`Only ${stock} ${item.unit} of ${item.name} in stock.`)
 const unitCost=kind==='receive'?num(b.unitCost,'Unit cost',{max:1e8}):null
 const expiry=opt(b.expiryDate);if(expiry&&!DAY.test(expiry))throw new HttpError(400,'Expiry must be a date.')
 let supplierId=kind==='receive'?opt(b.supplierId):null;if(supplierId&&!(await db.query('select 1 from suppliers where id=$1 and hospital_id=$2',[supplierId,ctx.hospitalId])).rows[0])throw new HttpError(404,'Supplier not found.')
 const m=(await db.query(`insert into store_moves(hospital_id,item_id,kind,qty,unit_cost,department,supplier_id,batch_no,expiry_date,reference,note,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning *`,
  [ctx.hospitalId,item.id,kind,qty,unitCost,department,supplierId,kind==='receive'?opt(b.batchNo)?.slice(0,40)??null:null,kind==='receive'?expiry:null,opt(b.reference)?.slice(0,80)??null,note,ctx.userId])).rows[0]
 if(kind==='receive'&&b.bookExpense&&unitCost&&unitCost>0){const sup=supplierId?(await db.query('select name from suppliers where id=$1',[supplierId])).rows[0]?.name:null
  const ex=await insertExpense(db,ctx,{category:b.expenseCategory||'Medical supplies',description:`Store: ${item.name} × ${qty} ${item.unit}`,vendor:sup,amount:r2(qty*unitCost),mode:b.mode||'other',reference:opt(b.reference)},{type:'store',id:m.id})
  await db.query('update store_moves set expense_id=$2 where id=$1',[m.id,ex.id])}
 await audit(db,ctx,'store_'+kind,'store_item',item.id,{qty,department});return {...m,stock:r2(stock+qty)}}

export async function listMoves(db:Db,ctx:Ctx,q:{itemId?:string;from?:string;to?:string}={}){requireRole(ctx,[...VIEW]);const p=period(q)
 const moves=(await db.query(`select m.*,i.name item_name,i.unit,s.name supplier_name,u.full_name by_name from store_moves m join store_items i on i.id=m.item_id left join suppliers s on s.id=m.supplier_id left join users u on u.id=m.created_by
  where m.hospital_id=$1 and ($2::uuid is null or m.item_id=$2) and (m.created_at at time zone 'Asia/Kolkata')::date between $3::date and $4::date order by m.created_at desc limit 1000`,[ctx.hospitalId,opt(q.itemId),p.from,p.to])).rows
 const consumption=(await db.query(`select m.department,i.name item_name,i.unit,sum(-m.qty)::float qty,round(sum(-m.qty*coalesce((select sum(qty*unit_cost)/nullif(sum(qty),0) from store_moves r where r.item_id=i.id and r.kind='receive' and r.unit_cost is not null),0)),2)::float value
  from store_moves m join store_items i on i.id=m.item_id where m.hospital_id=$1 and m.kind='issue' and (m.created_at at time zone 'Asia/Kolkata')::date between $2::date and $3::date group by 1,2,3 order by 1,5 desc`,[ctx.hospitalId,p.from,p.to])).rows
 return {...p,moves,consumption}}
