import {createHash,randomUUID} from 'node:crypto'
import type {PoolClient} from 'pg'
import type {components} from '../api/types'
import {reject} from '../security/http'

export type S=components['schemas']
export type Intent={
 setRef?:string;expires?:string;report?:S['RecoveryReport'];choice?:S['RecoveryOption']
 targets?:Record<string,number>; budgetLimitIdr?:number; exclude?:string[]; policy?:S['RecoveryPolicy']
 question?:string; questionId?:string; basis?:number; reason?:string; revisions?:number
}
export type Run={id:string;status:S['Run']['status'];goal:string;rev:number;input:Intent}
export function context(c:PoolClient,store:string,rev:number){
 const q=(sql:string,...values:unknown[])=>c.query(sql,[store,...values])
 const one=async(sql:string,...values:unknown[])=>(await q(sql,...values)).rows[0]
 return {q,one,store,rev}
}
export type Tx=ReturnType<typeof context>
export function hash(value:unknown){
 // Domain numbers are finite safe integers. Sort object keys by UTF-16, retain array order.
 const text=JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
 return createHash('sha256').update(text).digest('hex')
}
export async function audit(t:Tx,kind:string,id:string,reason:string,actor='OWNER',details:object={}){
 await t.q('insert into audit_logs(store_id,actor,kind,correlation_id,state_rev,reason,details) values($1,$2,$3,$4,$5,$6,$7)',actor,kind,id,t.rev,reason,details)
}
export async function event(t:Tx,id:string,label:string,kind='STATE'){
 await t.q(`insert into run_events(store_id,run_id,seq,payload)
 select $1,$2,coalesce(max(seq),0)+1,$3 from run_events where store_id=$1 and run_id=$2`,id,{label,kind,actor:'SYSTEM',basisRev:t.rev})
}
export async function loadRun(t:Tx,id:string):Promise<Run>{
 return await t.one(`select r.id,r.rev,r.status,r.goal,coalesce(s.snapshot,'{}') input from agent_runs r
 left join agent_steps s on (s.store_id,s.run_id,s.call_id)=(r.store_id,r.id,'manual')
 where r.store_id=$1 and r.id=$2 for update of r`,id)??reject(404,'NOT_FOUND')
}
export async function save(t:Tx,r:Run,status:Run['status'],label:string){
 await t.q(`update agent_runs set status=$3,rev=rev+1,lease_epoch=lease_epoch+1,lease_until=null,
 cancel_at=case when $3='CANCELLED' then now() else cancel_at end where store_id=$1 and id=$2`,r.id,status)
 await t.q(`insert into agent_steps(store_id,run_id,turn,call_id,snapshot) values($1,$2,0,'manual',$3)
 on conflict(store_id,run_id,turn,call_id) do update set snapshot=excluded.snapshot,rev=agent_steps.rev+1`,r.id,r.input)
 await event(t,r.id,label,status==='AWAITING_INPUT'?'QUESTION':status==='AWAITING_APPROVAL'?'REVIEW':'STATE')
}
export async function enqueue(t:Tx,goal:string,input:Intent,catalog?:number){
 const id=randomUUID()
 await t.q(`insert into agent_runs(store_id,id,cycle_id,mode,goal,status,catalog_version)
 select $1,$2,id,'MANUAL',$3,'QUEUED',$4 from cycles where store_id=$1 and active`,id,goal,catalog)
 await t.q("insert into agent_steps(store_id,run_id,turn,call_id,snapshot) values($1,$2,0,'manual',$3)",id,input)
 await event(t,id,'Perhitungan manual dijadwalkan.')
 return id
}
export async function invalidate(t:Tx,reason:string,only?:string){
 const changed=await t.q(`update checkpoints set status='STALE',rev=rev+1 where store_id=$1 and status='PENDING'
 and ($2::uuid is null or id=$2) returning id,run_id`,only)
 for(const row of changed.rows){
  const r=await loadRun(t,row.run_id)
  if(r.input.setRef)clearChoice(r.input)
  await save(t,r,'QUEUED','Data berubah. Hitung ulang sebelum menyetujui.')
  await audit(t,'STALE',row.id,reason,'SYSTEM')
 }
}
export async function bump(t:Tx,reason:string){
 t.rev=(await t.one('update stores set state_rev=state_rev+1 where id=$1 returning state_rev')).state_rev
 await invalidate(t,reason)
 await t.q("update recovery_sets set status='STALE' where store_id=$1 and status<>'STALE'")
 const affected=await t.q(`select r.id from agent_runs r join agent_steps s on (s.store_id,s.run_id)=(r.store_id,r.id)
 where r.store_id=$1 and s.call_id='manual' and r.status in ('QUEUED','AWAITING_INPUT') and s.snapshot ? 'setRef'`)
 for(const {id} of affected.rows){
  const r=await loadRun(t,id)
  clearChoice(r.input)
  await save(t,r,'QUEUED','Pilihan kedaluwarsa. Hitung ulang.')
 }
}
export function clearChoice(x:Intent){
 for(const key of ['setRef','expires','choice','report','basis','question','questionId','reason'] as const)delete x[key]
}
export function receipt(t:Tx,resourceId:string,status:string){return {resourceId,status,stateRev:t.rev}}
