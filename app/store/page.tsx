'use client'
import {useEffect,useState} from 'react'
import ModuleShell from '@/components/ModuleShell';import AutoMsg from '@/components/AutoMsg'
import {call,inr,dt,me as whoAmI} from '@/lib/client'
import {CsvButton,Kpis,PeriodBar,Period,TabBar,label,dOnly,presetPeriod,useTab} from '@/components/OpsKit'
const TABS=[['stock','Stock'],['move','Receive or issue'],['history','Movements'],['usage','Usage by department'],['items','Items']] as const
const K:Record<string,string>={receive:'Received',issue:'Issued',return:'Returned',adjust:'Adjusted'}
export default function Store(){
 const[tab,go]=useTab(TABS.map(t=>t[0])),[x,setX]=useState<any>(null),[msg,setMsg]=useState(''),[role,setRole]=useState(''),[filter,setFilter]=useState(''),[p,setP]=useState<Period>(presetPeriod('month'))
 const edit=['admin','pharmacy'].includes(role)
 const load=()=>call('/api/store?all=1').then(setX).catch(e=>setMsg(e.message))
 useEffect(()=>{whoAmI().then((m:any)=>setRole(m?.role||'')).catch(()=>{});load()},[])
 const items=(x?.items||[]).filter((i:any)=>i.active&&(!filter||(filter==='low'?i.low:filter==='expiry'?i.expiringSoon:i.category===filter)))
 const tabs=edit?TABS:TABS.filter(t=>!['move','items'].includes(t[0]))
 return <ModuleShell title="Store" eyebrow="Lab & pharmacy" description="General store for consumables, linen, stationery and other non-medicine items. Medicines stay in Pharmacy.">
  <TabBar tabs={tabs} tab={tab} go={go}/>
  {tab==='stock'&&x&&<>
   <Kpis items={[['Items',x.totals.items],['At or below reorder level',x.totals.low],['Stock value',inr(x.totals.value)]]}/>
   <div className="panel modulePanel"><div className="actionRow"><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All items</option><option value="low">Low stock</option><option value="expiry">Expiring in 60 days</option>{x.categories.map((c:string)=><option key={c} value={c}>{label(c)}</option>)}</select>
    <CsvButton name="store_stock" rows={items.map((i:any)=>({code:i.code||'',item:i.name,category:i.category,unit:i.unit,stock:i.stock,reorder_level:i.reorder_level,avg_cost:i.avg_cost??'',value:i.value??'',location:i.location||'',next_expiry:i.next_expiry||''}))}/></div>
    <table className="dataTable"><thead><tr><th>Item</th><th>Category</th><th className="num">In stock</th><th className="num">Reorder at</th><th className="num">Value</th><th>Next expiry</th><th>Last movement</th></tr></thead>
    <tbody>{items.map((i:any)=><tr key={i.id}><td><b>{i.name}</b>{i.code?<><br/><small>{i.code}</small></>:null}{i.location?<><br/><small>{i.location}</small></>:null}</td><td>{label(i.category)}</td>
     <td className="num">{i.stock} {i.unit}{i.low&&<><br/><span className="pill warnPill">Low</span></>}</td><td className="num">{Number(i.reorder_level)}</td><td className="num">{i.value!=null?inr(i.value):'—'}</td>
     <td>{i.next_expiry?dOnly(i.next_expiry):'—'}{i.expiringSoon&&<><br/><span className="pill warnPill">Within 60 days</span></>}</td><td>{i.last_move?dt(i.last_move):'—'}</td></tr>)}</tbody></table>
    {!items.length&&<p className="emptyState">{x.items.length?'Nothing matches this filter.':'No store items yet. Add them in the Items tab.'}</p>}</div></>}
  {tab==='move'&&edit&&x&&<Move items={x.items.filter((i:any)=>i.active)} suppliers={x.suppliers} done={(m:string)=>{setMsg(m);load()}} err={setMsg}/>}
  {tab==='history'&&<><PeriodBar value={p} onChange={setP}/><History p={p} err={setMsg}/></>}
  {tab==='usage'&&<><PeriodBar value={p} onChange={setP}/><Usage p={p} err={setMsg}/></>}
  {tab==='items'&&edit&&x&&<Items x={x} reload={load} err={setMsg}/>}
  <AutoMsg msg={msg} clear={()=>setMsg('')}/>
 </ModuleShell>}

const mblank={kind:'issue',itemId:'',qty:'',department:'',unitCost:'',supplierId:'',batchNo:'',expiryDate:'',reference:'',note:'',bookExpense:false,mode:'other'}
function Move({items,suppliers,done,err}:{items:any[];suppliers:any[];done:(m:string)=>void;err:(m:string)=>void}){const[f,setF]=useState<any>(mblank)
 const it=items.find(i=>i.id===f.itemId)
 const inp=(k:string,l:string,o:any={})=><label>{l}<input value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})} {...o}/></label>
 async function save(e:React.FormEvent){e.preventDefault();try{const r=await call('/api/store/moves','POST',f);done(`${K[f.kind]}. ${it?.name} now ${r.move.stock} ${it?.unit}.`);setF({...mblank,kind:f.kind,department:f.department})}catch(er:any){err(er.message)}}
 return <div className="panel modulePanel">
  <div className="actionRow">{['issue','receive','return','adjust'].map(k=><button key={k} type="button" className={f.kind===k?'chip on':'chip'} onClick={()=>setF({...f,kind:k})}>{k==='issue'?'Issue to department':k==='receive'?'Receive stock':k==='return'?'Return from department':'Adjust count'}</button>)}</div>
  <form className="formGrid" onSubmit={save}>
   <label>Item *<select required value={f.itemId} onChange={e=>setF({...f,itemId:e.target.value})}><option value="">Choose…</option>{items.map(i=><option key={i.id} value={i.id}>{i.name} ({i.stock} {i.unit})</option>)}</select></label>
   {inp('qty',f.kind==='adjust'?'Change (+ or −) *':'Quantity *',{type:'number',step:'any',required:true})}
   {['issue','return'].includes(f.kind)&&inp('department','Department *',{required:true,placeholder:'Ward A, OT, OPD…'})}
   {f.kind==='receive'&&<>{inp('unitCost','Unit cost ₹',{type:'number',min:0,step:'0.01'})}
    <label>Supplier<select value={f.supplierId} onChange={e=>setF({...f,supplierId:e.target.value})}><option value="">—</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    {inp('batchNo','Batch no.')}{inp('expiryDate','Expiry',{type:'date'})}
    <label>Add to expenses<select value={f.bookExpense?'1':'0'} onChange={e=>setF({...f,bookExpense:e.target.value==='1'})}><option value="0">No</option><option value="1">Yes</option></select></label>
    {f.bookExpense&&<label>Paid by<select value={f.mode} onChange={e=>setF({...f,mode:e.target.value})}>{['cash','upi','card','netbanking','cheque','other'].map(m=><option key={m} value={m}>{label(m)}</option>)}</select></label>}</>}
   {inp('reference','Reference (bill, indent no.)')}{inp('note',f.kind==='adjust'?'Reason *':'Note',{required:f.kind==='adjust'})}
   <button className="primary">Save</button></form>
  {!items.length&&<p className="emptyState">Add items in the Items tab first.</p>}</div>}

function History({p,err}:{p:Period;err:(m:string)=>void}){const[x,setX]=useState<any>(null)
 useEffect(()=>{call(`/api/store/moves?from=${p.from}&to=${p.to}`).then(setX).catch(e=>err(e.message))},[p.from,p.to])
 if(!x)return null
 return <div className="panel modulePanel"><div className="actionRow"><CsvButton name={`store_movements_${p.from}_${p.to}`} rows={x.moves.map((m:any)=>({when:dt(m.created_at),item:m.item_name,type:K[m.kind],qty:m.qty,unit:m.unit,department:m.department||'',supplier:m.supplier_name||'',unit_cost:m.unit_cost??'',batch:m.batch_no||'',reference:m.reference||'',note:m.note||'',by:m.by_name||''}))}/></div>
  <table className="dataTable"><thead><tr><th>When</th><th>Item</th><th>Type</th><th className="num">Qty</th><th>Department / supplier</th><th>Reference</th><th>By</th></tr></thead>
  <tbody>{x.moves.map((m:any)=><tr key={m.id}><td>{dt(m.created_at)}</td><td>{m.item_name}</td><td>{K[m.kind]}</td><td className="num">{m.qty>0?'+':''}{Number(m.qty)} {m.unit}</td><td>{m.department||m.supplier_name||'—'}{m.batch_no?<><br/><small>Batch {m.batch_no}</small></>:null}</td><td>{m.reference||'—'}{m.note?<><br/><small>{m.note}</small></>:null}</td><td>{m.by_name||'—'}</td></tr>)}</tbody></table>
  {!x.moves.length&&<p className="emptyState">No movements in this period.</p>}</div>}

function Usage({p,err}:{p:Period;err:(m:string)=>void}){const[x,setX]=useState<any>(null)
 useEffect(()=>{call(`/api/store/moves?from=${p.from}&to=${p.to}`).then(setX).catch(e=>err(e.message))},[p.from,p.to])
 if(!x)return null
 const total=x.consumption.reduce((s:number,c:any)=>s+c.value,0)
 return <div className="panel modulePanel"><Kpis items={[['Issued value',inr(total)],['Departments',new Set(x.consumption.map((c:any)=>c.department)).size]]}/>
  <div className="actionRow"><CsvButton name={`store_usage_${p.from}_${p.to}`} rows={x.consumption.map((c:any)=>({department:c.department,item:c.item_name,qty:c.qty,unit:c.unit,value:c.value}))}/></div>
  <table className="dataTable"><thead><tr><th>Department</th><th>Item</th><th className="num">Issued</th><th className="num">Value (avg cost)</th></tr></thead>
  <tbody>{x.consumption.map((c:any,i:number)=><tr key={i}><td>{c.department}</td><td>{c.item_name}</td><td className="num">{c.qty} {c.unit}</td><td className="num">{inr(c.value)}</td></tr>)}</tbody></table>
  {!x.consumption.length&&<p className="emptyState">Nothing issued in this period.</p>}</div>}

const iblank={id:'',code:'',name:'',category:'consumable',unit:'pcs',reorderLevel:'0',location:'',active:true}
function Items({x,reload,err}:{x:any;reload:()=>void;err:(m:string)=>void}){const[f,setF]=useState<any>(iblank)
 const inp=(k:string,l:string,o:any={})=><label>{l}<input value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})} {...o}/></label>
 async function save(e:React.FormEvent){e.preventDefault();try{const b={...f};if(!b.id)delete b.id;await call('/api/store','POST',b);setF(iblank);reload()}catch(er:any){err(er.message)}}
 return <>
  <div className="panel modulePanel"><h3>{f.id?'Edit item':'Add item'}</h3><form className="formGrid" onSubmit={save}>
   {inp('name','Name *',{required:true,placeholder:'Gloves (medium), A4 paper…'})}{inp('code','Code')}
   <label>Category<select value={f.category} onChange={e=>setF({...f,category:e.target.value})}>{x.categories.map((c:string)=><option key={c} value={c}>{label(c)}</option>)}</select></label>
   {inp('unit','Unit',{placeholder:'pcs, box, pair, ream'})}{inp('reorderLevel','Reorder level',{type:'number',min:0,step:'any'})}{inp('location','Shelf / location')}
   {f.id&&<label>Active<select value={f.active?'1':'0'} onChange={e=>setF({...f,active:e.target.value==='1'})}><option value="1">Active</option><option value="0">Inactive</option></select></label>}
   <button className="primary">{f.id?'Save changes':'Add item'}</button>{f.id&&<button type="button" onClick={()=>setF(iblank)}>Cancel</button>}</form></div>
  <div className="panel modulePanel"><table className="dataTable"><thead><tr><th>Item</th><th>Category</th><th>Unit</th><th className="num">Reorder at</th><th>Location</th><th></th></tr></thead>
   <tbody>{x.items.map((i:any)=><tr key={i.id} className={i.active?'':'cancelled'}><td>{i.name}{i.code?<><br/><small>{i.code}</small></>:null}</td><td>{label(i.category)}</td><td>{i.unit}</td><td className="num">{Number(i.reorder_level)}</td><td>{i.location||'—'}</td>
    <td><button onClick={()=>setF({id:i.id,code:i.code||'',name:i.name,category:i.category,unit:i.unit,reorderLevel:String(Number(i.reorder_level)),location:i.location||'',active:i.active})}>Edit</button></td></tr>)}</tbody></table></div>
 </>}
