import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import type {Pool} from 'pg'
import {sandbox,type Schema} from './manual'
import scenario from '../fixtures/scenario.json'
import event from '../fixtures/recovery.json'
import {transaction,setStore} from '../src/lib/db/store'
import {context} from '../src/lib/application/state'
import {world} from '../src/lib/application/world'
import {searchInput} from '../src/lib/application/recovery'
import {searchRecovery} from '../src/lib/domain/recovery'
export const approve=(c:Schema['Checkpoint'])=>({stateRev:c.plan.basisRev,digest:c.digest,decision:'APPROVE',acknowledgements:c.requiredAcks})
export async function orders(pool:Pool,owner:Pool,ids:string[]){
 const {store,call,card,step,create,prices}=await sandbox(pool,owner,ids)
 const other=await sandbox(pool,owner,ids)
 const read=async (sql:string)=>(await owner.query(sql,[store])).rows
 await prices()
 const a=await card((await step(await create(1))).checkpointId!)
 const b=await card((await step(await create(1))).checkpointId!)
 const submit=(c:Schema['Checkpoint'],key:string=randomUUID())=>call('decide','Receipt',c.checkpointId,approve(c),key)
 await assert.rejects(other.call('decide','Receipt',a.checkpointId,approve(a)),{status:404})
 await assert.rejects(call('decide','Receipt',a.checkpointId,{...approve(a),acknowledgements:[]}),{status:422})
 // Inject a genuine PostgreSQL exception during the first outbox insert on these two test connections only.
 const clients=await Promise.all([pool.connect(),pool.connect()])
 assert.notEqual((await clients[0]!.query('select pg_backend_pid() pid')).rows[0].pid,(await clients[1]!.query('select pg_backend_pid() pid')).rows[0].pid)
 const undo=clients.map(c=>{
  const original=c.query
  c.query=new Proxy(original,{apply(fn,self,args){
   if(String(args[0]).includes('insert into notification_jobs'))return Reflect.apply(fn,self,['select 1/0'])
   return Reflect.apply(fn,self,args)
  }})
  c.release()
  return ()=>{c.query=original}
 })
 try{await assert.rejects(submit(a),{code:'22012'})}finally{undo.forEach(fn=>fn())}
 for(const table of ['decisions','purchase_orders','reservations','notification_jobs'])
  assert.equal((await read('select id from '+table+' where store_id=$1')).length,0)
 assert.deepEqual(await card(a.checkpointId),a)
 const key=randomUUID()
 const [x,y]=await Promise.allSettled([submit(a,key),submit(b,key+'b')])
 assert.equal([x,y].filter(v=>v.status==='fulfilled').length,1)
 const [win,lose,chosen,k]=x.status==='fulfilled'?[x,y,a,key] as const:[y,x,b,key+'b'] as const
 assert(win.status==='fulfilled'&&lose.status==='rejected'&&lose.reason.status===409)
 assert.deepEqual(await Promise.all([submit(chosen,k),submit(chosen,k)]),[win.value,win.value])
 await assert.rejects(submit(chosen===a?b:a,k),{code:'KEY_REUSED'})
 await assert.rejects(submit(a),{status:409})
 const list=()=>call('orders','OrdersPage')
 const orders=(await list()).items
 assert.equal(orders.length,4)
 assert.equal((await read('select sum(amount)::int held from reservations where store_id=$1 and closed_at is null'))[0].held,3365550)
 assert.equal((await read('select id from notification_jobs where store_id=$1')).length,4)
 const kemas=orders.find(o=>o.supplier==='SUP-KEMAS')!
 assert.equal(kemas.totalIdr,280000)
 const receive=(rev:number,poRev:number,k:string=randomUUID())=>call('receive','Receipt',kemas.id,{stateRev:rev,poRev,fullReceipt:true},k)
 await assert.rejects(receive((await list()).stateRev,kemas.poRev),{status:409})
 const before=(await call('inventory','InventoryPage')).items.find(i=>i.ingredient==='KMS')!
 assert.equal(before.inbound,0)
 // Isolated fixture for the confirmed state before supplier API integration.
 await owner.query("update purchase_orders set status='CONFIRMED',eta=13,rev=rev+1 where store_id=$1 and id=$2",[store,kemas.id])
 const inbound=(await call('inventory','InventoryPage')).items.find(i=>i.ingredient==='KMS')!
 assert(inbound.inbound>0&&inbound.stock===before.stock)
 const rev=(await list()).stateRev,rkey=randomUUID()
 const receipt=await receive(rev,kemas.poRev+1,rkey)
 assert.deepEqual(await receive(rev,kemas.poRev+1,rkey),receipt)
 await assert.rejects(receive(rev,kemas.poRev+1),{status:409})
 const after=(await call('inventory','InventoryPage')).items.find(i=>i.ingredient==='KMS')!
 assert.equal(after.inbound,0)
 assert.equal(after.stock,before.stock+inbound.inbound)
 assert.deepEqual(await read('select amount::int from cash_entries where store_id=$1'),[{amount:-280000}])
 console.log('PASS B12 C16 D21 F35 two pool clients, rollback 22012, duplicate key, stale, four jobs, one full receipt')
 const test=await sandbox(pool,owner,ids)
 await test.prices()
 const targets=scenario.targetPortions
 const limited=await test.step(await test.create(1,{targets,...event,policy:{...event.policy,flexibility:[...event.policy.flexibility,{menu:'PGO',minimumRequiredPortions:0}]}}))
 assert.equal(limited.recovery?.status,'SEARCH_LIMIT')
 const narrow={runRev:limited.runRev,questionId:limited.questionId,narrowScope:{menu:'PGO',basisRev:1,newFloor:59}}
 const resolved=await test.step(await test.call('answer','Run',limited.runId,narrow))
 assert.equal(resolved.recovery?.evaluated,82)
 console.log('PASS G39 persisted LIMIT and explicit 82')
 for(const name of ['KEMAS','TANI'])await bound(pool,owner,ids,'SUP-'+name)
 const old=await sandbox(pool,owner,ids)
 const base=await old.card((await old.step(await old.create(0))).checkpointId!)
 await old.call('decide','Receipt',base.checkpointId,approve(base))
 const initial=(await old.call('orders','OrdersPage')).items
 await owner.query("update purchase_orders set status='CONFIRMED',rev=rev+1 where store_id=$1",[old.store])
 await old.prices((await old.call('orders','OrdersPage')).stateRev)
 const current=(await old.call('orders','OrdersPage')).items
 assert.deepEqual(current.map(p=>p.lines),initial.map(p=>p.lines))
 assert(current.every(o=>o.lines.reduce((n,l)=>n+l.allocatedShippingIdr,0)===o.shippingIdr))
 console.log('PASS B11 confirmed prices immutable, freight allocated once')
 const fresh=await sandbox(pool,owner,ids)
 await fresh.prices()
 const original=await fresh.card((await fresh.step(await fresh.create(1))).checkpointId!)
 const lines=original.plan.lines.map(({supplier,ingredient,packs})=>({supplier,ingredient,packs}))
 const edited=await fresh.call('preview','Checkpoint',original.checkpointId,{stateRev:1,digest:original.digest,edit:{lines,portions:original.plan.portions}})
 const double=await Promise.allSettled([1,2].map(()=>fresh.call('decide','Receipt',edited.checkpointId,approve(edited))))
 assert.equal(double.filter(d=>d.status==='fulfilled').length,1)
 assert(double.some(d=>d.status==='rejected'&&d.reason.status===409))
 const currentRev=(await fresh.call('orders','OrdersPage')).stateRev
 const menu=await fresh.card((await fresh.step(await fresh.create(currentRev,{goal:'MARGIN'}))).checkpointId!)
 await fresh.call('decide','Receipt',menu.checkpointId,approve(menu))
 assert.equal((await fresh.call('orders','OrdersPage')).items.length,4)
 console.log('PASS C16 concurrent double click after edit, menu approval separate')
}
export async function choose(s:Awaited<ReturnType<typeof sandbox>>,r:Schema['Run'],total:number){
 const o=r.recovery?.options.find(v=>v.total===total)
 assert(o)
 const a={questionId:r.questionId,runRev:r.runRev,recoverySelection:{optionRef:o.optionRef,basisRev:r.stateRev,acceptLimitForReviewIdr:o.proposedLimitIdr}}
 await assert.rejects(s.call('answer','Run',r.runId,{...a,recoverySelection:{...a.recoverySelection,acceptLimitForReviewIdr:1}}),{status:422})
 const next=await s.step(await s.call('answer','Run',r.runId,a))
 assert.equal(next.stateRev,r.stateRev)
 return s.card(next.checkpointId!)
}
async function bound(pool:Pool,owner:Pool,ids:string[],supplier:string){
 const s=await sandbox(pool,owner,ids)
 await s.prices()
 const base=await s.card((await s.step(await s.create(1))).checkpointId!)
 await s.call('decide','Receipt',base.checkpointId,approve(base))
 const {stateRev,items}=await s.call('orders','OrdersPage')
 const po=items.find(p=>p.supplier===supplier)!
 const q=async(sql:string)=>(await owner.query(sql,[s.store,po.id])).rows
 const set=(eta:number)=>q("update purchase_orders set status='CONFIRMED',rev=rev+1,eta="+eta+" where store_id=$1 and id=$2")
 const read=()=>transaction(pool,async c=>{
  await setStore(c,s.store)
  const w=await world(context(c,s.store,stateRev))
  assert.equal(w.cycle.opening,250)
  const policy={...event.policy,flexibility:[]} as Schema['RecoveryPolicy']
  const k=searchInput(w,{targets:{...scenario.targetPortions,GKL:32},exclude:['SUP-UNGGAS'],policy,budgetLimitIdr:3400000})
  assert.equal(k.initialPortions,250)
  return searchRecovery(k)
 })
 await set(14)
 const late=await read()
 if(supplier==='SUP-TANI'){
  assert.deepEqual(late.cashGap,{total:242,held:1203000,newIdr:3486700,missingIdr:464700})
  assert.equal(late.rows.length,0)
  console.log('PASS G39 Tani 14h held 1203000 new 3486700 gap 464700')
  return
 }
 assert.equal(late.rows[0]?.amount,3693600)
 await set(13)
 const check=async()=>{
  const a=(await read()).rows[0]!
  assert.deepEqual([a.amount,a.newIdr,a.freeAfter],[3401600,3121600,823400])
 }
 await check()
 await q('update reservations set amount=amount-1 where store_id=$1 and po_id=$2')
 await assert.rejects(read(),{code:'LOCKED_CONTEXT_REQUIRED'})
 await q('update reservations set amount=amount+1 where store_id=$1 and po_id=$2')
 await q("insert into cash_entries(store_id,po_id,amount,kind) values($1,$2,-280000,'PAID')")
 await owner.query('update stores set cash=cash-280000 where id=$1',[s.store])
 await check()
 const request={...event,targets:scenario.targetPortions,exclude:['SUP-UNGGAS']}
 const card=await choose(s,await s.step(await s.create(stateRev,request)),242)
 assert(card.locked.includes(po.id)&&card.requiredAcks.includes('RAISE_LIMIT'))
 assert.equal(card.plan.totalIdr,3121600)
 const approved=await s.call('decide','Receipt',card.checkpointId,approve(card))
 const latest=(await s.call('orders','OrdersPage')).items.find(o=>o.id===po.id)!
 await s.call('receive','Receipt',po.id,{stateRev:approved.stateRev,poRev:latest.poRev,fullReceipt:true})
 await check()
 for(const table of ['notification_jobs','cash_entries','reservations'])assert.equal((await q('select id from '+table+' where store_id=$1 and po_id=$2')).length,1)
 console.log('PASS G39 Kemas 13/14h paid and received 3401600/3693600, one job')
}
