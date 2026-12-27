import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import type {Pool} from 'pg'
import event from '../fixtures/recovery.json'
import seed from '../fixtures/scenario.json'
import {sandbox} from './manual'
import {approve,choose} from './orders'
import {drain} from '../src/lib/application/delivery'
type Box=Awaited<ReturnType<typeof sandbox>>
async function start(s:Box,acara=false){
 await s.prices()
 const r=await s.step(await s.create(1,{targets:seed.targetPortions,...(acara?event:{})}))
 const c=acara?await choose(s,r,250):await s.card(r.checkpointId!)
 const k=randomUUID()
 await s.call('decide','Receipt',c.checkpointId,approve(c),k)
 return {c,k}
}
const orders=(s:Box)=>s.call('orders','OrdersPage')
async function reply(s:Box,code:string,reply:object){
 const o=await orders(s)
 const po=o.items.find(i=>i.supplier==='SUP-'+code&&i.status==='SENT')!
 return s.call('reply','Receipt',po.id,{stateRev:o.stateRev,poRev:po.poRev,reply})
}
export async function simulation(pool:Pool,owner:Pool,ids:string[]){
 const make=()=>sandbox(pool,owner,ids)
 const s=await make(),b=await make()
 const {c,k}=await start(s)
 await Promise.all([drain(pool,s.token),drain(pool,s.token)])
 const first=await orders(s)
 assert(first.items.every(o=>o.status==='SENT'&&o.notifications[0]?.status==='SIMULATED'))
 await s.call('decide','Receipt',c.checkpointId,approve(c),k)
 assert.deepEqual(await orders(s),first)
 const unggas=first.items.find(p=>p.supplier==='SUP-UNGGAS')!
 const job=unggas.notifications[0]!
 await assert.rejects(b.call('retry','Receipt',job.jobId,{jobRev:job.jobRev,acceptDuplicateRisk:true}),{status:404})
 await assert.rejects(b.call('pdf','Receipt',unggas.id),{status:404})
 await assert.rejects(b.call('getPlan','Proposal',c.plan.id),{status:404})
 await assert.rejects(b.call('getCheckpoint','Checkpoint',c.checkpointId),{status:404})
 const text=await reply(s,'UNGGAS',{kind:'TEXT',text:'Harga baru hanya berikutnya. Baru berangkat 13 jam lagi.'})
 assert.equal(text.stateRev,first.stateRev)
 const pending=await owner.query("select payload from source_events where store_id=$1 and kind='PENDING_TEXT'",[s.store])
 assert.equal(pending.rows[0].payload.scope,'NEXT_ORDER_ONLY')
 assert.equal(pending.rows[0].payload.eta,'ETA_UNKNOWN')
 assert.equal((await s.get(text.resourceId)).status,'AWAITING_INPUT')
 assert.deepEqual(await orders(s),first)
 const no=await reply(s,'UNGGAS',{kind:'REJECT'})
 const review=await s.step(await s.get(no.resourceId))
 const change=await s.card(review.checkpointId!)
 assert.equal(change.plan.totalIdr,3516550)
 const analysis=await s.call('analysis','AnalysisPage',change.plan.id)
 assert(analysis.items.some(a=>a.metrics.some(m=>m.menu==='GBJ'&&m.platform==='GOFOOD'&&m.value===-185)))
 assert.equal(change.retained.length,2)
 assert.equal((await orders(s)).items.length,4)
 assert.equal((await owner.query("select id from decisions where store_id=$1",[s.store])).rowCount,1)
 await reply(s,'KEMAS',{kind:'CONFIRM'})
 await assert.rejects(s.call('decide','Receipt',change.checkpointId,approve(change)),{status:409})
 const revision=await s.card((await s.step(await s.get(review.runId))).checkpointId!)
 assert.equal(revision.locked.length,1)
 await s.call('decide','Receipt',revision.checkpointId,approve(revision))
 await drain(pool,s.token)
 for(const code of ['KEMAS','TANI']){
  const matches=(await orders(s)).items.filter(p=>p.supplier==='SUP-'+code)
  assert.equal(matches.length,1)
  assert.equal(matches[0]?.notifications.length,1)
 }
 assert.equal((await orders(s)).items.filter(o=>o.status==='CANCELLED').length,1)
 assert.equal((await owner.query("select id from notification_jobs where store_id=$1 and kind='CANCEL'",[s.store])).rowCount,0)
 console.log('PASS A1 C17 F35 G40 text has no effects, Unggas 3516550, fresh approval, Kemas/Tani once')
 await start(b,true)
 await drain(pool,b.token)
 const reject=await reply(b,'UNGGAS',{kind:'REJECT'})
 const options=await b.step(await b.get(reject.resourceId))
 assert.deepEqual(options.recovery!.options.map(a=>a.total),[235,242,250])
 const choice=await choose(b,options,242)
 assert.equal(choice.plan.recoveryChoice?.add,1600)
 const delay=await reply(b,'TANI',{kind:'DELAY',newLeadHours:14})
 await assert.rejects(b.call('decide','Receipt',choice.checkpointId,approve(choice)),{status:409})
 await assert.rejects(reply(b,'TANI',{kind:'CONFIRM'}),{status:409})
 const next=await b.step(await b.get(delay.resourceId))
 assert.equal(next.recovery!.options[0]!.amount,3396800)
 assert.equal(next.recovery!.options[0]!.total,234)
 const supplier=await make()
 await start(supplier)
 await drain(pool,supplier.token)
 await assert.rejects(reply(supplier,'UNGGAS',{kind:'PRICE',ingredient:'AYM',packSize:1000,packPriceIdr:330000}),{status:422})
 const price=await reply(supplier,'UNGGAS',{kind:'PRICE',ingredient:'AYM',packSize:5000,packPriceIdr:330000})
 const changed=await supplier.card((await supplier.step(await supplier.get(price.resourceId))).checkpointId!)
 assert(changed.plan.lines.some(l=>l.supplier==='SUP-UNGGAS'&&l.packPriceIdr===330000))
 await assert.rejects(reply(supplier,'TANI',{kind:'PARTIAL',ingredient:'CBR',packs:99}),{status:422})
 await reply(supplier,'TANI',{kind:'PARTIAL',ingredient:'CBR',packs:0})
 assert.equal((await supplier.card(changed.checkpointId)).status,'STALE')
 console.log('PASS A1 G40 event 235/242/250 then 234 at 3396800, PRICE, PARTIAL')
 const fail=await make()
 await start(fail)
 let calls=0
 await drain(pool,fail.token,async()=>{
  calls++
  if(calls===1)return 'FAILED'
  if(calls===2)throw Error('timeout')
  return 'SENT'
 })
 const out=await orders(fail)
 assert.equal(calls,4)
 assert.equal(out.items.filter(o=>o.status==='APPROVED').length,2)
 assert.equal(out.items.filter(o=>o.notifications[0]!.status==='SENT').length,2)
 await drain(pool,fail.token)
 assert.deepEqual(await orders(fail),out)
 for(const status of ['UNKNOWN','FAILED']){
  const j=out.items.flatMap(o=>o.notifications).find(n=>n.status===status)!
  const retry=(acceptDuplicateRisk:boolean)=>fail.call('retry','Receipt',j.jobId,{jobRev:j.jobRev,acceptDuplicateRisk})
  if(status==='UNKNOWN')await assert.rejects(retry(false),{status:422})
  await retry(status==='UNKNOWN')
  await assert.rejects(retry(true),{status:409})
 }
 await drain(pool,fail.token)
 assert((await orders(fail)).items.every(p=>p.status==='SENT'))
 console.log('PASS D21 simulated, isolated transport success, failure, timeout, explicit retry')
 const lost=await make()
 await start(lost)
 const lostJob=(await orders(lost)).items[0]!.notifications[0]!
 await owner.query("update notification_jobs set status='SENDING',lease_until=now()-interval '1 second' where store_id=$1 and id=$2",[lost.store,lostJob.jobId])
 await drain(pool,lost.token)
 const afterLoss=await orders(lost)
 assert.equal(afterLoss.items[0]!.notifications[0]!.status,'UNKNOWN')
 await drain(pool,lost.token)
 assert.deepEqual(await orders(lost),afterLoss)
 const cancelled=await make()
 await start(cancelled)
 await drain(pool,cancelled.token,async()=>'SENT')
 const changedPrice=await reply(cancelled,'UNGGAS',{kind:'PRICE',ingredient:'AYM',packSize:5000,packPriceIdr:330000})
 const newCard=await cancelled.card((await cancelled.step(await cancelled.get(changedPrice.resourceId))).checkpointId!)
 await cancelled.call('decide','Receipt',newCard.checkpointId,approve(newCard))
 const sent:string[]=[]
 await drain(pool,cancelled.token,async(_,kind)=>{sent.push(kind);return 'FAILED'})
 assert.deepEqual(sent,['CANCEL'])
 const cancelJob=(await orders(cancelled)).items.flatMap(o=>o.notifications).find(j=>j.kind==='CANCEL')!
 await cancelled.call('retry','Receipt',cancelJob.jobId,{jobRev:cancelJob.jobRev,acceptDuplicateRisk:false})
 await drain(pool,cancelled.token,async(_,kind)=>{sent.push(kind);return 'SENT'})
 assert.deepEqual(sent,['CANCEL','CANCEL','ORDER'])
 console.log('PASS D21 expired lease unknown, failed cancellation holds replacement until retry')
 const a=await make()
 let r=await a.step(await a.create(0))
 for(let n=1;n<=5;n++){
  const card=await a.card(r.checkpointId!)
  await a.call('decide','Receipt',card.checkpointId,{stateRev:0,digest:card.digest,decision:'REJECT',reason:'QUANTITY'})
  r=await a.get(r.runId)
  if(n===5)break
  assert.equal(r.status,'AWAITING_INPUT')
  r=await a.step(await a.call('answer','Run',r.runId,{runRev:r.runRev,questionId:r.questionId,targets:{GBJ:150+n*10}}))
 }
 assert.equal(r.status,'CLOSED_NO_ACTION')
 assert.equal((await orders(a)).items.length,0)
 console.log('PASS A2 four revisions, fifth rejection terminal')
 for(const reason of ['COST','SUPPLIER','OTHER']){
  const box=await make()
  const first=await box.step(await box.create(0))
  const card=await box.card(first.checkpointId!)
  await box.call('decide','Receipt',card.checkpointId,{stateRev:0,digest:card.digest,decision:'REJECT',reason})
  const row=await box.get(first.runId)
  const input={questionId:row.questionId,runRev:row.runRev}
  await assert.rejects(box.call('answer','Run',row.runId,{...input,text:'ubah'}),{status:422})
  const fix=reason==='COST'?{budgetLimitIdr:1500000}:reason==='OTHER'?{targets:seed.targetPortions}:{exclude:['SUP-UNGGAS']}
  const revised=await box.step(await box.call('answer','Run',row.runId,{...input,...fix}))
  if(reason==='OTHER')assert.equal(revised.status,'CLOSED_NO_ACTION')
  else assert.notDeepEqual((await box.card(revised.checkpointId!)).plan.lines,card.plan.lines)
 }
 console.log('PASS A2 COST, SUPPLIER, OTHER and unchanged offer blocked')
}
