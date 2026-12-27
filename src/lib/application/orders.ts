import {randomUUID} from 'node:crypto'
import {Problem,reject} from '../security/http'
import {audit,hash,save,bump,receipt,loadRun,invalidate,clearChoice,type Tx,type S,type Run} from './state'
import {world,type World} from './world'
import {calculate,type Draft} from './draft'
import {recordPolicy} from './recovery'

export async function list(t:Tx){
 const rows=(await t.q(`select p.*,coalesce((select json_agg(json_build_object('jobId',j.id,'jobRev',j.rev,'status',j.status,'kind',j.kind) order by j.kind)
 from notification_jobs j where j.store_id=p.store_id and j.po_id=p.id),'[]') notifications
 from purchase_orders p where store_id=$1 order by created_at,number`)).rows
 return {stateRev:t.rev,items:rows.map(p=>({id:p.id,poRev:p.rev,supplier:p.snapshot.supplier,lines:p.snapshot.rows,
  totalIdr:Number(p.amount),shippingIdr:p.snapshot.shippingIdr,etaHours:p.eta,status:p.status,notifications:p.notifications,
  actions:p.status==='SENT'?['REPLY','PDF']:p.status==='CONFIRMED'?['RECEIVE','PDF']:['PDF']}))}
}
export async function release(t:Tx,id:string){
 const result=await t.q('update reservations set closed_at=now(),rev=rev+1 where store_id=$1 and po_id=$2 and closed_at is null',id)
 if(!result.rowCount)reject(409,'RESERVATION')
}
async function purchase(t:Tx,r:Run,w:World,d:Draft){
 const {card}=d
 const budget=r.input.choice?.proposedLimitIdr??r.input.budgetLimitIdr
 if(r.input.policy)await recordPolicy(t,w,r.input,card.plan.portions,budget!)
 await t.q('update cycles set target=$2,budget=$3,operating=$4,rev=rev+1 where store_id=$1 and active',card.plan.portions,budget,d.operations)
 for(const id of card.replaced){
  const old=await t.one("update purchase_orders set status='CANCELLED',rev=rev+1 where store_id=$1 and id=$2 and status in ('SENT','APPROVED') returning id",id)
  if(!old)reject(409,'LOCKED')
  await release(t,id)
  await t.q("update notification_jobs set status='VOID',rev=rev+1 where store_id=$1 and po_id=$2 and status in ('PENDING','FAILED')",id)
  await t.q(`insert into notification_jobs(store_id,po_id,channel,kind,status)
    select store_id,po_id,channel,'CANCEL','PENDING' from notification_jobs where store_id=$1 and po_id=$2 and kind='ORDER' and status='SENT'`,id)
  await audit(t,'PO',id,'CANCELLED','SYSTEM')
 }
 for(const id of card.retained){
  await t.q("update constraints set status='REVIEWED',rev=rev+1 where store_id=$1 and snapshot->>'po'=$2 and status='ACTIVE'",id)
 }
 for(const o of d.orders.filter(o=>o.changed)){
  const id=randomUUID()
  await t.q(`insert into purchase_orders(store_id,id,cycle_id,supplier_id,checkpoint_id,number,status,amount,eta,snapshot)
   select $1,$2,$3,id,$4,$5,'APPROVED',$6,$7,$8 from suppliers where store_id=$1 and code=$9`,
   id,w.cycle.id,card.checkpointId,'JK-'+id.slice(0,12).toUpperCase(),o.totalIdr,o.eta,o,o.supplier)
  for(const l of o.lines)await t.q(`insert into po_lines(store_id,po_id,ingredient_id,packs,price)
   select $1,$2,id,$3,$4 from ingredients where store_id=$1 and sku=$5`,id,l.packs,l.packPriceIdr,l.ingredient)
  await t.q('insert into reservations(store_id,po_id,amount,capacity) values($1,$2,$3,$4)',id,o.totalIdr,JSON.stringify(o.lines))
  await t.q("insert into notification_jobs(store_id,po_id,channel,kind,status) values($1,$2,$3,'ORDER','PENDING')",id,card.delivery)
  await audit(t,'PO',id,'APPROVED','SYSTEM',{amount:o.totalIdr})
 }
}
async function decline(t:Tx,r:Run,b:Extract<S['decideInput'],{decision:'REJECT'}>){
 const x=r.input
 clearChoice(x)
 x.revisions=(x.revisions??0)+1
 if(x.revisions>4||r.goal!=='PURCHASE')return save(t,r,'CLOSED_NO_ACTION','Usulan ditolak. Tidak ada perubahan.')
 x.reason=b.reason
 x.questionId=randomUUID()
 x.basis=t.rev
 x.question={COST:'Berapa batas belanja?',SUPPLIER:'Pemasok mana yang dikecualikan?',QUANTITY:'Berapa porsi per menu?',OTHER:'Ubah batas, pemasok atau komposisi untuk ditinjau kembali.'}[b.reason]
 await save(t,r,'AWAITING_INPUT',x.question)
}
export async function decide(t:Tx,id:string,b:S['decideInput'],session:string){
 const cp=await t.one('select * from checkpoints where store_id=$1 and id=$2 for update',id)
 const r=await loadRun(t,cp.run_id)
 if(r.status!=='AWAITING_APPROVAL'||cp.status!=='PENDING')reject(409,'STALE')
 const d:Draft=cp.snapshot
 const ack=b.decision==='APPROVE'?b.acknowledgements:[]
 const status=b.decision==='APPROVE'?'APPROVED':'REJECTED'
 let w:World|undefined
 if(b.decision==='APPROVE'){
  if(hash([...ack].sort())!==hash([...d.card.requiredAcks].sort()))reject(422,'ACKS')
  if((await t.one("select id from notification_jobs where store_id=$1 and status in ('UNKNOWN','SENDING')")))reject(409,'DELIVERY_PENDING')
  let fresh:Draft|undefined
  try{
   w=await world(t)
   fresh=calculate(t,w,r,d.edit??undefined,{id:cp.plan_id,checkpointId:id,expiresAt:d.deadline})
  }catch(e){
   if(!(e instanceof RangeError||e instanceof Problem&&[409,422].includes(e.status)))throw e
  }
  if(!fresh||hash(d)!==cp.digest||hash(fresh)!==cp.digest||Date.parse(d.deadline)<=Date.now()){
   await invalidate(t,'BASIS',id)
   return {conflict:'STALE'}
  }
 }
 const claimed=await t.q("update checkpoints set status=$3,rev=rev+1 where store_id=$1 and id=$2 and status='PENDING'",id,status)
 if(!claimed.rowCount)reject(409,'STALE')
 await t.q(`insert into decisions(store_id,checkpoint_id,session_id,version,action,acknowledgements)
 select $1,$2,id,$3,$4,$5 from sessions where store_id=$1 and token_digest=$6 and revoked_at is null`,id,cp.rev,b.decision,JSON.stringify(ack),session)
 if(b.decision==='REJECT'){
  await decline(t,r,b)
  await audit(t,'REJECT',id,b.reason)
 }else{
  if(d.card.plan.kind==='MENU'){
   for(const a of d.card.plan.changes)await t.q(`update channel_listings l set price=$2,promo_bps=case when $3 then 0 else promo_bps end,rev=l.rev+1
    from menu_items m where l.store_id=$1 and (l.store_id,l.menu_id)=(m.store_id,m.id) and m.sku=$4 and l.platform=$5`,a.afterIdr,a.action==='DISABLE_PROMO',a.menu,a.platform)
   await save(t,r,'COMPLETED','Perubahan menu diterapkan di simulasi.')
  }else{
   await purchase(t,r,w!,d)
   const pending=await t.one("select id from notification_jobs where store_id=$1 and status='PENDING'")
   await save(t,r,pending?'EXECUTING':'AWAITING_SUPPLIER',pending?'Disetujui. Menunggu pengiriman simulasi.':'Syarat ditinjau. Minta konfirmasi ulang tanpa mengirim ulang.')
  }
  await bump(t,'APPROVED')
  await audit(t,'APPROVE',id,status,'OWNER',{ack,amount:d.card.plan.totalIdr,limit:r.input.choice?.proposedLimitIdr})
 }
 return receipt(t,r.id,status)
}
export async function receive(t:Tx,id:string){
 const w=await world(t)
 const po=w.kitchen.ledger.find(o=>o.id===id)
 if(!po||po.status!=='CONFIRMED')reject(409,'NOT_CONFIRMED')
 for(const line of po.lines){
  const qty=line.packSize*line.packs
  const row=await t.one('update ingredients set stock=stock+$3,rev=rev+1 where store_id=$1 and sku=$2 returning id',line.ingredient,qty)
  await t.q(`insert into stock_entries(store_id,po_id,line_id,ingredient_id,qty,kind)
   select $1,$2,id,$3,$4,'RECEIVED' from po_lines where store_id=$1 and po_id=$2 and ingredient_id=$3`,id,row.id,qty)
 }
 const delta=po.paid?0:-po.totalIdr
 if(!po.paid){
  await t.q("insert into cash_entries(store_id,po_id,amount,kind) values($1,$2,$3,'RECEIVED')",id,delta)
  await t.q('update stores set cash=cash+$2 where id=$1',delta)
 }
 await release(t,id)
 await t.q("update purchase_orders set status='RECEIVED',rev=rev+1 where store_id=$1 and id=$2",id)
 await bump(t,'RECEIVED')
 await audit(t,'RECEIVE',id,'RECEIVED','OWNER',{cashDeltaIdr:delta,before:'CONFIRMED'})
 return receipt(t,id,'RECEIVED')
}
