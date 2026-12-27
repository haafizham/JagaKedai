import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import type {Pool} from 'pg'
import seed from '../fixtures/scenario.json'
import {seedStore} from '../src/lib/db/seed'
import {transaction} from '../src/lib/db/store'
import {execute,digest} from '../src/lib/application/session'
import {routes,validateInput,validateResponse} from '../src/lib/api/boundary'
import type {components} from '../src/lib/api/types'

export type Schema=components['schemas']
export async function sandbox(pool:Pool,owner:Pool,ids:string[]){
 const store=randomUUID(), token=randomBytes(32).toString('base64url'),salt=randomUUID()
 assert.equal((await owner.query('select current_database() db')).rows[0].db,'jagakedai_test')
 ids.push(store)
 await transaction(pool,async c=>{
  await seedStore(c,store)
  await c.query("insert into sessions(store_id,token_digest,epoch,expires_at) values ($1,$2,1,now()+interval '1 hour')",[store,digest(token)])
 })
 async function call<K extends keyof Schema>(op:string,type:K,id?:string,body?:object,key:string=randomUUID()){
  const route=routes.find(r=>r.op===op)!
  if(body)validateInput(route,body)
  const f=body as Record<string,never>|undefined
  const cmd={op,token,id,key:body?key:undefined,body,rev:f?.stateRev,mode:f?.mode,digest:f?.digest,
   resourceRev:f?.runRev??f?.documentRev??f?.poRev??f?.jobRev}
  const response=await execute(pool,salt,cmd,(data,proof)=>{
   validateResponse(route,data,proof)
  })
  return response.data as Schema[K]
 }
 const get=(id:string)=>call('getRun','Run',id)
 const card=(id:string)=>call('getCheckpoint','Checkpoint',id)
 async function step(r:Schema['Run']){
  await call('advance','Event',r.runId,{runRev:r.runRev,afterSeq:r.lastSeq})
  return get(r.runId)
 }
 const create=(stateRev:number,extra:object={targets:seed.targetPortions})=>
  call('createRun','Run',undefined,{stateRev,mode:'MANUAL',goal:'PURCHASE',...extra})
 async function prices(stateRev=0){
  const {resourceId:id}=await call('sample','Receipt',undefined,{mode:'MANUAL'})
  const doc=await call('document','DocumentPage',id)
  assert.equal(doc.items.length,4)
  for(const [i,line] of seed.priceDocument.entries())assert.deepEqual({...doc.items[i],...line},doc.items[i])
  const {digest,documentRev}=doc.items[0]!
  const input={digest,documentRev,stateRev}
  const key=randomUUID()
  const result=await call('confirm','Receipt',id,input,key)
  assert.deepEqual(await call('confirm','Receipt',id,input,key),result)
  await assert.rejects(call('confirm','Receipt',id,input),{status:409})
  return result
 }
 return {store,token,call,get,card,step,create,prices}
}

export async function manual(pool:Pool,owner:Pool,ids:string[]){
 const {store,call,get,card,step,create,prices}=await sandbox(pool,owner,ids)
 const r=await step(await create(0,{text:'250 porsi'}))
 assert.equal(r.status,'AWAITING_INPUT')
 assert(!r.checkpointId&&r.questionId)
 const answer={runRev:r.runRev,questionId:r.questionId,targets:seed.targetPortions}
 await assert.rejects(call('answer','Run',r.runId,{...answer,questionId:randomUUID()}),{status:409})
 const draft=await step(await call('answer','Run',r.runId,answer))
 const first=await card(draft.checkpointId!)
 assert.equal(first.plan.limitIdr,4225000)
 const confirmation=await prices()
 assert.equal(confirmation.stateRev,1)
 assert.equal((await card(first.checkpointId)).status,'STALE')
 assert.equal((await owner.query("select count(*)::int n from agent_runs where store_id=$1 and goal='PRICE_CHANGE'",[store])).rows[0].n,1)
 assert.equal((await owner.query("select count(*)::int n from catalog_versions where store_id=$1 and version=2",[store])).rows[0].n,4)
 const newer=await step(await get(draft.runId))
 const current=await card(newer.checkpointId!)
 assert.equal(current.plan.totalIdr,3365550)
 const lines=current.plan.lines.map(({supplier,ingredient,packs})=>({supplier,ingredient,packs}))
 const edit=(edited:object[])=>call('preview','Checkpoint',current.checkpointId,{digest:current.digest,stateRev:1,edit:{lines:edited,portions:seed.targetPortions}})
 for(const bad of [[...lines,lines[0]!],lines.slice(1),[{...lines[0],packs:100},...lines.slice(1)]]){
  await assert.rejects(edit(bad),{status:422})
  assert.deepEqual(await card(current.checkpointId),current)
 }
 await assert.rejects(edit([{...lines[0],shippingIdr:0},...lines.slice(1)]),{status:400})
 const fresh=await edit(lines)
 assert.notEqual(fresh.digest,current.digest)
 assert.equal((await card(current.checkpointId)).status,'STALE')
 await assert.rejects(call('decide','Receipt',current.checkpointId,{stateRev:1,digest:current.digest,decision:'APPROVE',acknowledgements:current.requiredAcks}),{status:409})
 const pending=await get(draft.runId)
 assert.equal(pending.stateRev,1)
 await call('cancel','Run',pending.runId,{runRev:pending.runRev})
 assert.equal((await card(fresh.checkpointId)).status,'CANCELLED')
 assert(!(await step(await create(1,{targets:seed.targetPortions,budgetLimitIdr:0}))).checkpointId)
 const settings={stateRev:1,minimumReserveIdr:2100000,minMarginBps:2100,maxPriceIncreaseBps:1000}
 await assert.rejects(call('settings','Receipt',undefined,{...settings,minimumReserveIdr:8000000}),{status:422})
 assert.equal((await call('settings','Receipt',undefined,settings)).stateRev,2)
 const expiring=await step(await create(2))
 await owner.query("update checkpoints set expires_at=now()-interval '1 minute' where store_id=$1 and id=$2",[store,expiring.checkpointId])
 assert.equal((await card(expiring.checkpointId!)).status,'STALE')
 assert.equal((await get(expiring.runId)).status,'QUEUED')
 const menu=await step(await create(2,{goal:'MARGIN'}))
 assert.equal((await card(menu.checkpointId!)).plan.kind,'MENU')
 assert.equal((await call('menus','MenusPage')).items.length,24)
 assert.equal((await call('inventory','InventoryPage')).items.length,12)
 assert((await call('audit','AuditPage')).items.some(a=>a.kind==='PRICE_CHANGE'))
 console.log('PASS A4 A5 B8 B13 C16 manual, prices, stale, edits, cancel, settings')
}
