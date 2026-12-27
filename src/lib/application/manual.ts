import {randomUUID} from 'node:crypto'
import {reject} from '../security/http'
import {portions,type Counts} from '../domain/supply'
import {audit,enqueue,hash,loadRun,save,type Tx,type S,type Run} from './state'
import {calculate,persist,type Draft} from './draft'
import {margins,prices,settings,world} from './world'
import type {Command} from './session'
import {active,propose,select} from './recovery'
import {list,receive} from './orders'
import {reply} from './supplier'
import {documentFor,retry} from './delivery'

export async function readRun(t:Tx,id:string){
 const r=await loadRun(t,id)
 const events=(await t.q('select payload,seq from run_events where store_id=$1 and run_id=$2 order by seq',id)).rows.map(a=>({...a.payload,seq:a.seq,runId:id}))
 const plans=(await t.q('select id,status,plan_id from checkpoints where store_id=$1 and run_id=$2 order by created_at',id)).rows
 return {runId:id,status:r.status,mode:'MANUAL',runRev:r.rev,stateRev:t.rev,events,lastSeq:events.at(-1)?.seq??0,
  checkpointId:plans.find(p=>p.status==='PENDING')?.id,proposalIds:plans.map(p=>p.plan_id),
  question:r.input.question,questionId:r.input.questionId,recovery:r.input.report}
}
export function ask(t:Tx,r:Run,reason:string,question:string){
 Object.assign(r.input,{questionId:randomUUID(),basis:t.rev,question,reason})
 return save(t,r,'AWAITING_INPUT',question)
}
async function advance(t:Tx,r:Run){
 if(r.status!=='QUEUED')reject(409,'STATE')
 if(r.goal==='PURCHASE'&&!r.input.targets)return ask(t,r,'QUANTITY','Berapa porsi untuk setiap menu?')
 const w=await world(t)
 if(r.goal==='REVIEW'){
  await audit(t,'MARGINS',r.id,'REVIEW','SYSTEM',{items:margins(w).items})
  return save(t,r,'COMPLETED','Margin dihitung tanpa mengubah harga.')
 }
 if(r.goal==='PURCHASE'){
  r.input=await active(t,r.input)
  if(r.input.policy&&!r.input.choice)return propose(t,r,w)
 }
 const draft=calculate(t,w,r)
 if(draft&&r.input.revisions){
  const old=await t.one("select snapshot from checkpoints where store_id=$1 and run_id=$2 and status='REJECTED' order by created_at desc limit 1",r.id)
  const terms=(d:Draft)=>hash([d.card.plan.lines,d.card.plan.portions,d.card.plan.limitIdr,d.input.policy])
  if(old&&terms(old.snapshot)===terms(draft))return save(t,r,'CLOSED_NO_ACTION','Tidak ada alternatif berbeda untuk batas baru.')
 }
 if(draft)return persist(t,w,r,draft)
 return save(t,r,'CLOSED_NO_ACTION','Tidak ada perubahan yang layak dalam batas ini.')
}
async function answer(t:Tx,r:Run,b:S['answerInput']){
 const x=r.input
 if(r.status!=='AWAITING_INPUT'||b.questionId!==x.questionId||x.basis!==t.rev)reject(409,'STALE')
 if(x.reason==='TEXT')reject(422,'STRUCTURED_REPLY_REQUIRED')
 if(x.reason==='SELECT'||x.reason==='LIMIT')return select(t,r,await world(t),b)
 if(!('targets' in b||'budgetLimitIdr' in b||'exclude' in b))reject(422,'ANSWER')
 if(x.reason==='QUANTITY'&&!b.targets)reject(422,'TARGETS')
 if(x.reason==='COST'&&b.budgetLimitIdr===undefined||x.reason==='SUPPLIER'&&!b.exclude?.length)reject(422,'DETAIL')
 if(b.targets){portions(b.targets as Counts);x.targets=b.targets as Counts}
 if(b.exclude)x.exclude=b.exclude
 if(b.budgetLimitIdr!==undefined)x.budgetLimitIdr=b.budgetLimitIdr
 delete x.questionId
 delete x.question
 delete x.reason
 await save(t,r,'QUEUED','Jawaban diterima untuk dihitung ulang.')
}
export async function business(t:Tx,cmd:Command){
 const {op,body}=cmd,id=cmd.id!
 const stateRev=t.rev
 if(op==='dashboard'){
  const w=await world(t),k=w.kitchen
  const freeIdr=k.store.cashBalanceIdr-k.store.minimumReserveIdr-Number(w.cycle.operating)-
   k.ledger.reduce((n,p)=>n+(p.paid?0:p.totalIdr),0)
  const rows=(await t.q(`select r.id,r.goal,r.status,r.mode,c.id checkpoint from agent_runs r
    left join checkpoints c on (r.store_id,r.id)=(c.store_id,c.run_id) and c.status='PENDING'
    where r.store_id=$1 order by r.created_at desc limit 500`)).rows
  return {stateRev,items:rows.map(r=>({kind:r.goal,priority:r.checkpoint?1:2,status:r.status,mode:r.mode,
   runId:r.id,checkpointId:r.checkpoint??undefined,reason:r.goal,freeIdr}))}
 }
 if(op==='reply')return reply(t,id,(body as S['replyInput']).reply)
 if(op==='retry')return retry(t,id,body as S['retryInput'])
 if(op==='pdf')return documentFor(t,id)
 if(op==='orders')return list(t)
 if(op==='receive')return receive(t,id)
 if(op==='confirm')return prices(t,id)
 if(op==='settings')return settings(t,body as S['settingsInput'])
 if(op==='audit'){
  const items=(await t.q(`select created_at at_time,actor,kind,correlation_id,reason,details from audit_logs where store_id=$1 order by created_at desc,id limit 500`)).rows
  return {stateRev,items:items.map(a=>({at:a.at_time.toISOString(),kind:a.kind,actor:a.actor,resourceRef:a.correlation_id,
   before:a.details?.before??'—',after:a.details?.after??a.reason,cashDeltaIdr:a.details?.cashDeltaIdr??0}))}
 }
 if(op==='menus')return {stateRev,items:margins(await world(t)).items}
 if(op==='createRun'){
  const {targets,budgetLimitIdr,exclude,policy,goal}=body as S['createRunInput']
  if(targets)portions(targets as Counts)
  const input={targets:targets as Counts,budgetLimitIdr,exclude,policy}
  const run=await enqueue(t,goal,goal==='PURCHASE'?await active(t,input):input)
  await audit(t,'RUN',run,goal)
  return readRun(t,run)
 }
 if(op==='getRun')return readRun(t,id)
 if(['answer','cancel','advance'].includes(op)){
  const r=await loadRun(t,id)
  if(op==='cancel'){
   if(!['QUEUED','RUNNING','AWAITING_INPUT','AWAITING_APPROVAL'].includes(r.status))reject(409,'STATE')
   await t.q("update checkpoints set status='CANCELLED',rev=rev+1 where store_id=$1 and run_id=$2 and status='PENDING'",id)
   r.input={}
   await t.q("update recovery_sets set status='STALE' where store_id=$1 and run_id=$2",id)
   await save(t,r,'CANCELLED','Proses dibatalkan pemilik.')
  }else if(op==='answer')await answer(t,r,body as S['answerInput'])
  else {
   const {afterSeq}=body as S['advanceInput']
   const prior=await readRun(t,id)
   if(afterSeq>prior.lastSeq)reject(409,'SEQUENCE')
   await advance(t,r)
   return (await readRun(t,id)).events.filter(e=>e.seq>afterSeq)
  }
  await audit(t,op.toUpperCase(),id,'MANUAL')
  return readRun(t,id)
 }
 if(op==='getPlan'||op==='analysis'){
  const d:Draft=(await t.one('select snapshot from plans where store_id=$1 and id=$2',id)).snapshot
  const {plan}=d.card
  if(op==='getPlan')return plan
  const common={basisRev:plan.basisRev,sourceRefs:plan.sourceRefs,assumptions:['Data contoh'],warnings:plan.warnings}
  return {stateRev,items:[{...common,kind:'COST',label:'Perhitungan siklus',metrics:plan.summary},
   ...('marginsAtPurchase' in d?d.marginsAtPurchase:[]).map(l=>({...common,kind:'MARGIN',label:l.status,
    metrics:[{code:'MARGIN',unit:'IDR',value:l.marginIdr,menu:l.menu,platform:l.platform}]})),
   ...d.options.map(o=>({...common,kind:'OPTION',label:o.change.action,optionRef:o.ref,allowed:true,
    metrics:[{code:'PRICE',unit:'IDR',value:o.change.afterIdr,menu:o.change.menu,platform:o.change.platform}]}))]}
 }
 if(op==='getCheckpoint'||op==='preview'){
  const row=await t.one('select * from checkpoints where store_id=$1 and id=$2',id)
  if(op==='getCheckpoint')return {...row.snapshot.card,digest:row.digest,status:row.status}
  const r=await loadRun(t,row.run_id)
  if(r.status!=='AWAITING_APPROVAL')reject(409,'STATE')
  const w=await world(t)
  const draft=calculate(t,w,r,(body as S['previewInput']).edit)??reject(422,'EDIT')
  return persist(t,w,r,draft,row.plan_id)
 }
 reject(503,'NOT_IMPLEMENTED')
}
