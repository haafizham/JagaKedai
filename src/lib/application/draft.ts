import {randomUUID} from 'node:crypto'
import {reject} from '../security/http'
import {available,funds,offerId,portions,requirements,type Counts} from '../domain/supply'
import {compare,reducePortions,shortages} from '../domain/procurement'
import {checkPlan,type Market,type Plan} from '../domain/check-plan'
import {changes,reconcile} from '../domain/ledger'
import {allocate,valuation} from '../domain/valuation'
import {listings,ratings} from '../domain/menu'
import {hash,save,audit,type Run,type S,type Tx} from './state'
import {margins,type World} from './world'
import {assess} from './recovery'
import {projection} from '../domain/projection'

type Edit=S['previewInput']['edit']
type Identity={id:string;checkpointId:string;expiresAt:string}
function rebuild(m:Market,edit:Extract<Edit,{lines:unknown}>):Plan{
 const itemsBySupplierIdr:Counts={}
 let shippingIdr=0,totalIdr=0
 const lines=edit.lines.map(l=>{
  const o=m.catalog.find(a=>offerId(a)===offerId(l))??reject(422,'OFFER')
  const costIdr=o.packPriceIdr*l.packs
  if(!itemsBySupplierIdr[l.supplier])shippingIdr+=m.suppliers.find(s=>s.code===l.supplier)!.shippingFeeIdr
  itemsBySupplierIdr[l.supplier]=(itemsBySupplierIdr[l.supplier]??0)+costIdr
  totalIdr+=costIdr
  return {...o,packs:l.packs,costIdr}
 })
 return {lines,itemsBySupplierIdr,shippingIdr,totalIdr:totalIdr+shippingIdr}
}
const metric=(code:string,value:number|null,unit='IDR')=>({code,value,unit})

export function calculate(t:Tx,w:World,r:Run,edit?:Edit,identity?:Identity){
 const k=w.kitchen,x=r.input
 const {id,checkpointId,expiresAt}=identity??{id:randomUUID(),checkpointId:randomUUID(),expiresAt:x.expires??new Date(Date.now()+900000).toISOString()}
 const sourceRefs=w.sources
 const target:Counts=x.targets??k.targetPortions
 const initialPortions:number=w.cycle.opening??portions(target)
 if(r.goal==='PURCHASE'&&portions(target)>initialPortions)reject(422,'TARGET')
 const ledger=reconcile({...k,initialPortions,excluded:[...new Set([...k.excluded,...x.exclude??[]])]})
 const locked=ledger.retained.map(o=>o.id)
 const base={schemaVersion:'3.3.0',store:t.store,cycle:w.cycle.id,run:r.id,version:w.version,
  ledger:k.ledger,settings:k.store,initialPortions,edit:edit??null,deadline:expiresAt,input:x}
 const shared={id,basisRev:t.rev,engine:'3.3.0',sourceRefs}
 if(r.goal==='MARGIN'){
  if(edit&&!('optionRefs' in edit))reject(422,'EDIT')
  const {options}=margins(w)
  const refs=edit?.optionRefs??options.filter((o,i)=>options.findIndex(p=>p.change.menu===o.change.menu&&p.change.platform===o.change.platform)===i).map(o=>o.ref)
  const selected=refs.map(ref=>options.find(o=>o.ref===ref)?.change??reject(404,'OPTION'))
  if(new Set(selected.map(c=>c.menu+c.platform)).size!==selected.length)reject(422,'DUPLICATE')
  if(!selected.length)return
  const plan={...shared,kind:'MENU',portions:target,changes:selected,warnings:['VOLUME_RISK'],lines:[],totalIdr:0,shippingIdr:0,limitIdr:0,summary:[]}
  const card={checkpointId,expiresAt,plan,requiredAcks:plan.warnings,retained:[],locked:[],replaced:[],delivery:'NONE'}
  return {...base,card,options,orders:[],operations:Number(w.cycle.operating)}
 }
 if(edit&& !('lines' in edit))reject(422,'EDIT')
 const retained=ledger.retained
 if(x.policy){
  if(!x.choice||!x.setRef||!x.report||hash(assess(w,x,x.setRef).report)!==hash(x.report)||
   !x.report.options.some(o=>hash(o)===hash(x.choice)))reject(409,'STALE')
  if(edit)reject(422,'SELECT_AGAIN')
 }
 const cash=funds(k,initialPortions,retained,x.choice?.proposedLimitIdr??x.budgetLimitIdr)
 const kitchen={...k,targetPortions:target}
 const ctx={orders:retained,policy:x.policy}
 const selected=x.choice?.portions as Counts|undefined
 const full=requirements(kitchen,selected??target,ctx)
 const market={catalog:k.catalog,suppliers:k.suppliers,now:k.now,deadline:full.deadline,excluded:ledger.excluded}
 const m={...market,catalog:available(k.catalog,retained)}
 const comparison=compare(m,shortages(full),cash.limit)
 let counts=selected??target,plan=comparison.primary?.plan,safety=true
 if(!plan||!comparison.primaryAffordable){
  if(x.policy||cash.limit<0||comparison.reason==='SEARCH_LIMIT'||comparison.reason==='NO_PURCHASE')return
  const reduced=reducePortions(k,market,target,ratings(k,valuation(market)),cash.limit,ctx)
  if(!reduced.plan||!reduced.portions)return
  plan=reduced.plan
  counts=reduced.portions
  safety=false
 }
 if(edit){
  counts=edit.portions as Counts
  for(const key of new Set([...Object.keys(counts),...Object.keys(target)]))
   if((counts[key]??0)>(target[key]??0))reject(422,'PORTIONS')
  plan=rebuild(m,edit)
 }
 const d=requirements(kitchen,counts,{...ctx,safety})
 const checked=checkPlan(m,shortages(d),plan,cash.limit)
 if(x.choice&&x.choice.amount!==cash.paid+cash.held+plan.totalIdr)reject(409,'AMOUNT')
 const diff=changes(ledger,m,plan)
 const orders=k.suppliers.flatMap(s=>{
  const lines=plan.lines.filter(l=>l.supplier===s.code)
  if(!lines.length)return []
  const allocated=allocate(lines,s.shippingFeeIdr)
  const rows=allocated.map(({supplier,ingredient,packs,packSize,packPriceIdr,freight})=>
   ({supplier,ingredient,packs,packSize,packPriceIdr,costIdr:packs*packPriceIdr,allocatedShippingIdr:freight}))
  return [{supplier:s.code,name:s.name,eta:k.now+s.leadTimeHours,lines,rows,shippingIdr:s.shippingFeeIdr,
   totalIdr:allocated.reduce((n,l)=>n+l.landedIdr,0),changed:diff.changed.includes(s.code)}]
 })
 const replaced=[...ledger.replacements.values()].filter(o=>!diff.unchanged.includes(o.id)).map(o=>o.id)
 const v=valuation(market,plan,retained.filter(o=>!d.late.includes(o.id)))
 const marginsAtPurchase=listings(k,v)
 const risk=marginsAtPurchase.some(l=>l.status==='MERAH'||l.marginIdr===null)
 const cycle=projection(x.policy?{...kitchen,recovery:{policy:x.policy,budgetLimitIdr:x.budgetLimitIdr!}}:kitchen,counts,market,plan,retained,0)
 const warnings=[...checked.risks,...(safety?[]:['NO_SAFETY']),...(d.prepared<initialPortions?['REDUCED_PORTIONS']:[]),
  ...(risk?['MARGIN_RISK']:[]),...(d.late.length?['LATE_INBOUND']:[]),...(replaced.length?['REPLACE_PO']:[])]
 const summary=[metric('OPERATIONS',cash.operations),metric('FREE',cash.free),metric('RESERVE',k.store.minimumReserveIdr),
  metric('HELD',cash.held),metric('PAID',cash.paid),metric('FREE_AFTER',cash.free-plan.totalIdr),
  metric('CYCLE_SPEND',cash.paid+cash.held+plan.totalIdr),metric('DEADLINE',d.deadline,'jam')]
 summary.push(metric('RESULT_FULL',cycle.fullIdr),metric('RESULT_LOW',cycle.lowIdr),metric('BREAK_EVEN',cycle.breakEven,'porsi'))
 if(!edit&&safety)summary.push(metric('SINGLE',comparison.single?.totalIdr??null),metric('DIFFERENCE',comparison.differenceIdr))
 if(x.choice?.add)warnings.push('RAISE_LIMIT')
 const proposal={...shared,kind:'PURCHASE',recoveryChoice:x.choice,portions:counts,lines:orders.flatMap(o=>o.rows),changes:[],warnings,
  totalIdr:plan.totalIdr,shippingIdr:plan.shippingIdr,limitIdr:cash.limit,summary}
 const card={checkpointId,expiresAt,plan:proposal,requiredAcks:warnings,locked,replaced,
  retained:diff.unchanged.filter(id=>!locked.includes(id)),delivery:'SIMULATED',policy:x.policy}
 return {...base,card,orders,operations:cash.operations,coverage:d.rows,options:[],marginsAtPurchase}
}
export type Draft=NonNullable<ReturnType<typeof calculate>>
export async function persist(t:Tx,w:World,r:Run,d:Draft,parent?:string){
 const {card}=d,{plan}=card,digest=hash(d)
 if(parent)await t.q("update checkpoints set status='STALE',rev=rev+1 where store_id=$1 and plan_id=$2 and status='PENDING'",parent)
 const prev=parent??(await t.one('select id from plans where store_id=$1 and run_id=$2 order by created_at desc limit 1',r.id))?.id
 await t.q(`insert into plans(store_id,id,run_id,kind,parent_id,engine_version,basis_rev,snapshot,digest,deadline)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,plan.id,r.id,plan.kind,prev,plan.engine,t.rev,d,digest,card.expiresAt)
 for(const line of plan.lines){
  const item=w.catalog.find(a=>offerId(a)===offerId(line))!
  await t.q('insert into plan_lines(store_id,plan_id,item_id,packs) values($1,$2,$3,$4)',plan.id,item.id,line.packs)
 }
 await t.q(`insert into checkpoints(store_id,id,run_id,plan_id,kind,digest,basis_rev,status,expires_at,snapshot)
 values($1,$2,$3,$4,$5,$6,$7,'PENDING',$8,$9)`,card.checkpointId,r.id,plan.id,plan.kind,digest,t.rev,card.expiresAt,d)
 await save(t,r,'AWAITING_APPROVAL','Tinjau perubahan dan risiko sebelum menyetujui.')
 await audit(t,parent?'EDIT':'PREVIEW',card.checkpointId,'PENDING',parent?'OWNER':'SYSTEM',{before:prev,after:plan.id})
 return {...card,digest,status:'PENDING'}
}
