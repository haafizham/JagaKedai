import {createHash} from 'node:crypto'
import type {Pool} from 'pg'
import {transaction,resolve,setStore} from '../db/store'
import {render,type Document} from '../integrations/pdf'
import {reject} from '../security/http'
import {audit,bump,context,hash,receipt,type Tx,type S} from './state'
import type {Draft} from './draft'

export async function documentFor(t:Tx,id:string){
 const row=await t.one(`select p.number,p.created_at,p.snapshot,c.snapshot as approved,c.digest,s.code,p.amount
 from purchase_orders p join suppliers s on (s.store_id,s.id)=(p.store_id,p.supplier_id)
 join checkpoints c on (c.store_id,c.id)=(p.store_id,p.checkpoint_id)
 join decisions d on (d.store_id,d.checkpoint_id)=(c.store_id,c.id)
 where p.store_id=$1 and p.id=$2 and c.status='APPROVED' and d.action='APPROVE'`,id)
 if(!row)reject(404,'NOT_FOUND')
 const d:Draft=row.approved
 const po=d.orders.find(o=>o.supplier===row.code&&o.changed)
 if(!po||hash(d)!==row.digest||hash(po)!==hash(row.snapshot)||po.totalIdr!==Number(row.amount))reject(409,'SNAPSHOT')
 const doc:Document={number:row.number,at:row.created_at,version:d.version,supplier:po.supplier,
  rows:po.rows,shippingIdr:po.shippingIdr,totalIdr:po.totalIdr}
 return doc
}
export async function retry(t:Tx,id:string,b:S['retryInput']){
 const job=await t.one('select * from notification_jobs where store_id=$1 and id=$2',id)
 if(job.rev!==b.jobRev||!['FAILED','UNKNOWN'].includes(job.status))reject(409,'STATE')
 if(job.status==='UNKNOWN'&&!b.acceptDuplicateRisk)reject(422,'DUPLICATE_RISK')
 if(job.channel!=='SIMULATED')reject(409,'CHANNEL')
 await t.q("update notification_jobs set status='PENDING',rev=rev+1,lease_until=null where store_id=$1 and id=$2",id)
 await audit(t,'RETRY',id,'PENDING','OWNER',{before:job.status,ack:b.acceptDuplicateRisk})
 return receipt(t,id,'PENDING')
}
type Outcome='SENT'|'SIMULATED'|'FAILED'|'UNKNOWN'
type Transport=(pdf:Buffer,kind:string)=>Promise<Outcome>
type Claim={id:string;rev:number;po:string;attempt:number;kind:string;doc:Document}
async function scoped<T>(pool:Pool,token:string,fn:(t:Tx)=>Promise<T>){
 return transaction(pool,async c=>{
  const key=createHash('sha256').update(token).digest('hex')
  const store=await resolve(c,key)
  if(!store)reject(401,'SESSION')
  await setStore(c,store)
  const {rows:[s]}=await c.query('select state_rev from stores where id=$1 for update',[store])
  if(!s||await resolve(c,key)!==store)reject(401,'SESSION')
  return fn(context(c,store,s.state_rev))
 })
}
async function syncRuns(t:Tx){
 const jobs=(await t.q(`select status from notification_jobs where store_id=$1 and status in ('PENDING','SENDING','UNKNOWN','FAILED')`)).rows
 const failed=jobs.some(j=>['UNKNOWN','FAILED'].includes(j.status))
 const status=failed?'PARTIAL_FAILED':jobs.length?'EXECUTING':'AWAITING_SUPPLIER'
 await t.q(`update agent_runs set status=$2,rev=rev+1 where store_id=$1 and status in ('EXECUTING','PARTIAL_FAILED') and status<>$2`,status)
}
async function claim(t:Tx):Promise<Claim|undefined>{
 const lost=await t.q(`update notification_jobs set status='UNKNOWN',rev=rev+1,lease_until=null
 where store_id=$1 and status='SENDING' and lease_until<=clock_timestamp() returning id`)
 for(const {id} of lost.rows){
  await t.q("update delivery_attempts set status='UNKNOWN' where store_id=$1 and job_id=$2 and status='SENDING'",id)
  await audit(t,'DELIVERY',id,'UNKNOWN','SYSTEM')
 }
 if(lost.rowCount)await syncRuns(t)
 const job=await t.one(`select j.* from notification_jobs j join purchase_orders p on (p.store_id,p.id)=(j.store_id,j.po_id)
 join checkpoints c on (c.store_id,c.id)=(p.store_id,p.checkpoint_id)
 where j.store_id=$1 and j.status='PENDING' and j.channel='SIMULATED' and c.snapshot->'card'->>'delivery'=j.channel
 and ((j.kind='CANCEL' and p.status='CANCELLED' and exists(select from notification_jobs old
   where old.store_id=p.store_id and old.po_id=p.id and old.kind='ORDER' and old.status='SENT'))
 or (j.kind='ORDER' and p.status='APPROVED' and not exists(
  select from purchase_orders prior join notification_jobs cancel on (prior.store_id,prior.id)=(cancel.store_id,cancel.po_id)
  where prior.store_id=p.store_id and prior.supplier_id=p.supplier_id and cancel.kind='CANCEL' and cancel.status not in ('SIMULATED','SENT'))))
 order by j.kind,j.created_at,j.id limit 1 for update of j skip locked`)
 if(!job)return
 const doc=await documentFor(t,job.po_id)
 await t.q("update notification_jobs set status='SENDING',rev=rev+1,lease_until=clock_timestamp()+interval '60 seconds' where store_id=$1 and id=$2",job.id)
 const a=await t.one(`insert into delivery_attempts(store_id,job_id,attempt,status)
 select $1,$2,coalesce(max(attempt),0)+1,'SENDING' from delivery_attempts where store_id=$1 and job_id=$2 returning attempt`,job.id)
 return {id:job.id,rev:job.rev+1,po:job.po_id,kind:job.kind,doc,attempt:a.attempt}
}
async function finish(t:Tx,c:Claim,status:Outcome){
 const job=await t.one(`update notification_jobs set status=case when lease_until<=clock_timestamp() then 'UNKNOWN' else $4 end,
 lease_until=null,rev=rev+1 where store_id=$1 and id=$2 and rev=$3 and status='SENDING' returning status`,c.id,c.rev,status)
 if(!job)return
 await t.q('update delivery_attempts set status=$4,evidence=$5 where store_id=$1 and job_id=$2 and attempt=$3',c.id,c.attempt,job.status,{version:c.doc.version,kind:c.kind})
 if(c.kind==='ORDER'&&['SENT','SIMULATED'].includes(job.status)){
  await t.q("update purchase_orders set status='SENT',rev=rev+1 where store_id=$1 and id=$2 and status='APPROVED'",c.po)
  await bump(t,'SENT')
 }
 await syncRuns(t)
 await audit(t,'DELIVERY',c.id,job.status,'SYSTEM')
}
// Local channel only. A test transport is injected solely by isolated integration tests.
export async function drain(pool:Pool,token:string,transport:Transport=async()=>'SIMULATED'){
 for(let n=0;n<12;n++){
  const c=await scoped(pool,token,claim)
  if(!c)return
  let status:Outcome='FAILED'
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
   const pdf=render(c.doc)
   status='UNKNOWN'
   status=await Promise.race([transport(pdf,c.kind),new Promise<'UNKNOWN'>(ok=>{timer=setTimeout(()=>ok('UNKNOWN'),8000)})])
  }catch{/* Keep definite render failure separate from ambiguous transport failure. */}
  finally{clearTimeout(timer)}
  await scoped(pool,token,t=>finish(t,c,status))
 }
}
