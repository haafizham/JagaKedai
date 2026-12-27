import {randomUUID} from 'node:crypto'
import {reject} from '../security/http'
import {audit,bump,enqueue,loadRun,receipt,save,type Tx,type S} from './state'
import {release} from './orders'
import {active} from './recovery'
import {margins,world} from './world'

type Reply=S['replyInput']['reply']
async function changePrice(t:Tx,supplier:string,p:Extract<Reply,{kind:'PRICE'}>,source:string){
 const item=await t.one(`select a.id,a.price from catalog_items a join suppliers s on (a.store_id,a.supplier_id)=(s.store_id,s.id)
 join ingredients i on (i.store_id,i.id)=(a.store_id,a.ingredient_id)
 where a.store_id=$1 and s.code=$2 and i.sku=$3 and a.pack_size=$4`,supplier,p.ingredient,p.packSize)
 if(!item||Number(item.price)===p.packPriceIdr)reject(422,'PRICE')
 const v=await t.one('update stores set catalog_version=catalog_version+1 where id=$1 returning catalog_version')
 await t.q('update catalog_items set price=$3,rev=rev+1 where store_id=$1 and id=$2',item.id,p.packPriceIdr)
 await t.q('insert into catalog_versions(store_id,item_id,version,price,source) values($1,$2,$3,$4,$5)',item.id,v.catalog_version,p.packPriceIdr,source)
 const run=await enqueue(t,'PRICE_CHANGE',{},v.catalog_version)
 const review=margins(await world(t))
 await t.q("insert into agent_steps(store_id,run_id,turn,call_id,snapshot) values($1,$2,1,'margins',$3)",run,{basisRev:t.rev,items:review.items})
 await save(t,await loadRun(t,run),'COMPLETED','Margin diperiksa pada versi harga baru.')
 await audit(t,'PRICE_CHANGE',source,'SIMULATOR','SUPPLIER_SIM',{before:item.price,after:String(p.packPriceIdr)})
}
export async function reply(t:Tx,id:string,p:Reply){
 const row=await t.one(`select p.*,c.run_id from purchase_orders p join checkpoints c on (p.store_id,p.checkpoint_id)=(c.store_id,c.id)
 where p.store_id=$1 and p.id=$2`,id)
 if(row.status!=='SENT')reject(409,'STATE')
 const w=await world(t)
 const po=w.kitchen.ledger.find(o=>o.id===id)!
 const supplier=po.lines[0]!.supplier
 if(p.kind==='TEXT'){
  // Free text grants no authority. Keep only the review context until interpretation is enabled.
  const runId=await enqueue(t,'REVIEW',{})
  const source={po:id,poRev:row.rev,supplier,basisRev:t.rev,
   scope:/berikutnya|pesanan selanjutnya/i.test(p.text)?'NEXT_ORDER_ONLY':'UNVERIFIED',
   eta:'ETA_UNKNOWN',purpose:'OWNER_REVIEW'}
  await t.q("insert into source_events(store_id,kind,location,payload,expires_at) values($1,'PENDING_TEXT',$2,$3,now()+interval '15 minutes')",runId,source)
  const r=await loadRun(t,runId)
  r.input={basis:t.rev,questionId:randomUUID(),reason:'TEXT',question:'Pesan belum terverifikasi. Pastikan harga berlaku untuk PO ini dan jam tiba, lalu gunakan balasan terstruktur.'}
  await save(t,r,'AWAITING_INPUT',r.input.question!)
  await audit(t,'PENDING_TEXT',id,'UNVERIFIED','SUPPLIER_SIM')
  return receipt(t,runId,'AWAITING_INPUT')
 }
 if(p.kind==='CONFIRM'&&await t.one(`select id from constraints where store_id=$1 and status='ACTIVE'
  and snapshot->>'po'=$2 and snapshot->>'kind' in ('PRICE','DELAY','PARTIAL')`,id))reject(409,'REVIEW_REQUIRED')
 if(p.kind==='PRICE'||p.kind==='PARTIAL'){
  const l=po.lines.find(l=>l.ingredient===p.ingredient)
  if(!l||(p.kind==='PRICE'?p.packSize!==l.packSize:p.packs>=l.packs))reject(422,'TERMS')
 }
 if(p.kind==='DELAY'&&p.newLeadHours<=row.eta-w.kitchen.now)reject(422,'ETA')
 const payload={...p,supplier,po:id,poRev:row.rev}
 const source=await t.one('insert into source_events(store_id,kind,location,payload) values($1,$2,$3,$4) returning id',p.kind,id,payload)
 await t.q('insert into supplier_replies(store_id,po_id,po_rev,payload) values($1,$2,$3,$4)',id,row.rev,payload)
 const status=p.kind==='CONFIRM'?'CONFIRMED':p.kind==='REJECT'?'REJECTED':'SENT'
 await t.q('update purchase_orders set status=$3,rev=rev+1 where store_id=$1 and id=$2',id,status)
 if(status==='REJECTED')await release(t,id)
 if(p.kind!=='CONFIRM')await t.q("insert into constraints(store_id,event_id,status,snapshot) values($1,$2,'ACTIVE',$3)",source.id,payload)
 await bump(t,p.kind)
 if(p.kind==='PRICE')await changePrice(t,supplier,p,source.id)
 await audit(t,'REPLY',id,p.kind,'SUPPLIER_SIM',{before:'SENT',after:status,source:source.id})
 await t.q(`update agent_runs r set status='COMPLETED',rev=rev+1 where store_id=$1 and status='AWAITING_INPUT'
  and exists(select from source_events e where e.store_id=r.store_id and e.location=r.id::text and e.kind='PENDING_TEXT' and e.payload->>'po'=$2)`,id)
 const latest=await t.one("select run_id from checkpoints where store_id=$1 and kind='PURCHASE' and status='APPROVED' order by basis_rev desc limit 1")
 const run=await loadRun(t,latest.run_id)
 if(p.kind==='CONFIRM'){
  if(!await t.one("select id from purchase_orders where store_id=$1 and status in ('SENT','APPROVED')")&&run.status==='AWAITING_SUPPLIER')
   await save(t,run,'COMPLETED','Semua pesanan aktif dikonfirmasi.')
  return receipt(t,id,status)
 }
 const input=await active(t,{})
 if(run.status==='AWAITING_SUPPLIER'||run.status==='QUEUED'){
  run.input=input
  await save(t,run,'QUEUED','Balasan pemasok memerlukan perhitungan baru.')
  return receipt(t,run.id,p.kind)
 }
 const next=await enqueue(t,'PURCHASE',input)
 return receipt(t,next,p.kind)
}
