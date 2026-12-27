import {randomUUID} from 'node:crypto'
import {analyze} from '../domain/decision'
import {narrowScope,type SearchInput} from '../domain/recovery'
import {portions,type Counts} from '../domain/supply'
import {reject} from '../security/http'
import {hash,save,type Tx,type Run,type S,type Intent} from './state'
import type {World} from './world'

export async function active(t:Tx,x:Intent){
 const prev=await t.one(`select snapshot from checkpoints where store_id=$1 and kind='PURCHASE' and status='APPROVED'
 order by basis_rev desc limit 1`)
 if(!prev)return x
 const old:Intent=prev.snapshot.input
 if(old.policy){
  if(x.policy&&(hash(x.policy.commitments)!==hash(old.policy.commitments)||x.policy.prepHours!==old.policy.prepHours))reject(422,'COMMITMENT')
  if(x.targets&&hash(x.targets)!==hash(old.targets))reject(422,'TARGET')
  const limit=old.choice?.proposedLimitIdr??old.budgetLimitIdr
  if(x.budgetLimitIdr!==undefined&&x.budgetLimitIdr!==limit)reject(422,'LIMIT')
  return {...x,targets:old.targets,policy:x.policy??old.policy,budgetLimitIdr:limit,exclude:x.exclude??old.exclude}
 }
 return {...x,targets:x.targets??old.targets,budgetLimitIdr:x.budgetLimitIdr??old.budgetLimitIdr,exclude:x.exclude??old.exclude}
}
export function searchInput(w:World,x:Intent):SearchInput{
 return {...w.kitchen,version:'JK3.2',targetPortions:x.targets!,initialPortions:w.cycle.opening??portions(x.targets!),
  excluded:[...new Set([...w.kitchen.excluded,...x.exclude??[]])],recovery:{policy:x.policy!,budgetLimitIdr:x.budgetLimitIdr!}}
}
export function assess(w:World,x:Intent,setRef:string){
 return analyze(searchInput(w,x),{basisRev:w.kitchen.basisRev,setRef,sourceRefs:w.sources,sales:'SINGLE_FIXED',lossBps:0})
}
export async function recordPolicy(t:Tx,w:World,x:Intent,target:Counts,budget:number){
 const policy=x.policy!
 const row=await t.one(`insert into cycle_policies(store_id,cycle_id,rev,priority,original_target,current_target,budget,preview_allowed,prep_hours)
 select $1,$2,coalesce(max(rev),0)+1,$3,$4,$5,$6,$7,$8 from cycle_policies where store_id=$1 and cycle_id=$2 returning id,rev`,
 w.cycle.id,policy.priority,x.targets,target,budget,policy.allowBudgetPreview,policy.prepHours)
 for(const c of policy.commitments)await t.q(`insert into customer_commitments(store_id,policy_id,ref,menu_id,qty,status,deadline_hours,net_per_unit)
 select $1,$2,$3,id,$4,$5,$6,$7 from menu_items where store_id=$1 and sku=$8`,row.id,c.ref,c.committedPortions,c.commitmentStatus,c.fulfillmentDeadlineHours,c.netPerPortionIdr,c.menu)
 for(const f of policy.flexibility)await t.q(`insert into menu_floors(store_id,policy_id,menu_id,qty)
 select $1,$2,id,$3 from menu_items where store_id=$1 and sku=$4`,row.id,f.minimumRequiredPortions,f.menu)
 return row
}
export async function propose(t:Tx,r:Run,w:World){
 const x=r.input,ref=randomUUID(),start=performance.now()
 const {report,scope}=assess(w,x,ref)
 const policy=await recordPolicy(t,w,x,x.targets!,x.budgetLimitIdr!)
 const row=await t.one(`insert into recovery_sets(store_id,id,run_id,cycle_id,policy_id,state_rev,policy_rev,scope,scenario,elapsed,complete,status,expires_at)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,clock_timestamp()+interval '15 minutes') returning expires_at`,
 ref,r.id,w.cycle.id,policy.id,t.rev,policy.rev,scope,report,Math.round(performance.now()-start),report.exhaustive,report.status)
 for(const o of report.options)await t.q(`insert into recovery_options(store_id,set_id,inputs,outputs,prior_limit,proposed_limit,portions,commitments,risks,cost_evidence)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,ref,{targets:x.targets,policy:x.policy},o,report.budgetLimitIdr,o.proposedLimitIdr,o.portions,JSON.stringify(x.policy!.commitments),JSON.stringify(o.add?['RAISE_LIMIT']:[]),{sources:w.sources,amount:o.amount})
 x.setRef=ref
 x.expires=row.expires_at.toISOString()
 x.basis=t.rev
 x.report=report as S['RecoveryReport']
 if(!report.options.length&&report.status!=='SEARCH_LIMIT'){
  await save(t,r,'CLOSED_NO_ACTION','Tidak ada usulan yang dapat disahkan. '+report.status)
  return
 }
 x.questionId=randomUUID()
 x.reason=report.status==='SEARCH_LIMIT'?'LIMIT':'SELECT'
 x.question=x.reason==='LIMIT'?'Batasi rentang porsi untuk menghitung ulang.':'Pilihan mana yang ingin ditinjau?'
 await save(t,r,'AWAITING_INPUT',x.question)
}
export async function select(t:Tx,r:Run,w:World,b:S['answerInput']){
 const x=r.input
 if(!x.report||!x.setRef||!x.expires||Date.parse(x.expires)<=Date.now())reject(409,'STALE')
 const set=await t.one('select * from recovery_sets where store_id=$1 and id=$2 and run_id=$3 and state_rev=$4 and expires_at>clock_timestamp()',x.setRef,r.id,t.rev)
 if(!set||set.status==='STALE'||hash(set.scenario)!==hash(x.report))reject(409,'STALE')
 if('narrowScope' in b&&x.reason==='LIMIT'){
  if(b.narrowScope.basisRev!==t.rev)reject(409,'STALE')
  const next=narrowScope(searchInput(w,x),{kind:'LIMIT',owner:true,runRev:r.rev,questionId:x.questionId!,constraintSetRef:x.setRef},b,randomUUID())
  x.policy=next.input.recovery.policy as S['RecoveryPolicy']
  await t.q("update recovery_sets set status='STALE' where store_id=$1 and id=$2",x.setRef)
  delete x.report
  delete x.setRef
 }else if('recoverySelection' in b&&x.reason==='SELECT'){
  const a=b.recoverySelection
  if(a.basisRev!==t.rev||!set.complete)reject(409,'STALE')
  const choice=x.report.options.find(o=>o.optionRef===a.optionRef)??reject(404,'OPTION')
  if(choice.proposedLimitIdr!==a.acceptLimitForReviewIdr||(choice.add&&!x.policy!.allowBudgetPreview))reject(422,'LIMIT')
  x.choice=choice
 }else reject(422,'ANSWER')
 delete x.questionId
 delete x.question
 delete x.reason
 await save(t,r,'QUEUED','Pilihan disimpan untuk tinjauan. Belum ada pesanan baru.')
}
