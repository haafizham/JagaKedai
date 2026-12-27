// Pure checks AFTER schema validation. The server supplies current, trusted data.
// Does not authorize a purchase, reserve funds or write data.
function requireRule(ok, code) { if (!ok) throw new Error(code) }
const sum = xs => xs.reduce((a,b) => a+b,0)
export function checkReport(r) {
  const ids=new Set(), refs=new Set(), floor=new Map(), flexible=new Set()
  for(const c of r.policy.commitments){
    requireRule(!refs.has(c.ref),'DUPLICATE_COMMITMENT')
    refs.add(c.ref)
    floor.set(c.menu,(floor.get(c.menu)??0)+c.committedPortions)
  }
  const committed=sum([...floor.values()])
  for(const f of r.policy.flexibility){
    requireRule(!flexible.has(f.menu),'DUPLICATE_FLOOR')
    flexible.add(f.menu)
    floor.set(f.menu,Math.max(floor.get(f.menu)??0,f.minimumRequiredPortions))
  }
  const within=r.options.some(o=>o.status==='WITHIN_LIMIT')
  if(r.status==='READY'||r.status==='PREVIEW_ONLY'){
    requireRule(r.exhaustive && r.evaluated>0 && r.options.length>0 && within===(r.status==='READY'),'INCONSISTENT_STATUS')
  } else requireRule(!r.options.length,'NO_ACTION')
  if(r.status==='SEARCH_LIMIT')requireRule(!r.exhaustive,'LIMIT')
  if(r.status==='NO_FEASIBLE_OPTION')requireRule(r.exhaustive,'INCOMPLETE')
  for(const o of r.options){
    requireRule(!ids.has(o.optionRef),'DUPLICATE_OPTION')
    ids.add(o.optionRef)
    requireRule(o.basisRev===r.basisRev && o.priority===r.policy.priority,'STALE_OPTION')
    requireRule(o.total>0&&sum(Object.values(o.portions))===o.total&&o.committed===committed,'TOTAL')
    for(const [m,n] of floor)requireRule((o.portions[m]??0)>=n,'FLOOR')
    const delta=Math.max(0,o.amount-r.budgetLimitIdr)
    requireRule(o.add===delta&&o.proposedLimitIdr===r.budgetLimitIdr+delta,'BUDGET')
    requireRule(o.status===(delta?'PREVIEW_ONLY':'WITHIN_LIMIT')&&(!delta||r.policy.allowBudgetPreview),'PREVIEW')
  }
  return true
}
export function checkReview(r, selection, currentBasisRev) {
  checkReport(r)
  const o=r.options.find(v=>v.optionRef===selection.optionRef)
  requireRule(o && r.basisRev===currentBasisRev && selection.basisRev===currentBasisRev,'STALE_SELECTION')
  requireRule(o.proposedLimitIdr===selection.acceptLimitForReviewIdr,'REVIEW_LIMIT')
  return {optionRef:o.optionRef,reviewOnly:true}
}
// Called inside a locked transaction after authentication, expiry, ownership,
// idempotency, verified server totals and active checkpoint checks.
export function checkApproval(checkpoint, decision, currentRev) {
  requireRule(checkpoint.status==='PENDING' && decision.decision==='APPROVE','NO_APPROVAL')
  requireRule(decision.stateRev===currentRev && decision.digest===checkpoint.digest,'STALE_DECISION')
  const expected=new Set(checkpoint.requiredAcks)
  const acks=decision.acknowledgements
  requireRule(acks.length===expected.size && new Set(acks).size===acks.length && acks.every(a=>expected.has(a)),'ACKS')
  const choice=checkpoint.plan.recoveryChoice
  if(choice?.add>0)requireRule(expected.has('RAISE_LIMIT'),'MISSING_LIMIT_ACK')
  return true
}

// Validate cross-fields after DTO validation. The server still computes inputs from the ledger.
export function checkSignals(r){
  checkReport(r)
  const s=r.signals
  requireRule(r.exhaustive && r.status==='READY' && s?.basisRev===r.basisRev,'STALE_SIGNAL')
  const get=ref=>r.options.find(o=>o.optionRef===ref)
  const x=s.increment,c=s.cashStep
  requireRule(!!x===(s.reason==='COMPARABLE'),'BASIS')
  if(x){
    const a=get(x.baseRef),b=get(x.higherRef)
    requireRule(a?.status==='WITHIN_LIMIT' && b?.status==='PREVIEW_ONLY' && b.total-a.total===x.gap && x.gap>0,'PAIR')
    for(const k of new Set([...Object.keys(a.portions),...Object.keys(b.portions),x.menu]))
      requireRule((b.portions[k]??0)-(a.portions[k]??0)===(k===x.menu?x.gap:0),'MIX')
    requireRule(x.fullDeltaIdr===b.fullIdr-a.fullIdr && x.netIdr>0 && x.extraSold>=0 && x.extraSold<=x.gap,'INPUT')
    const diff=n=>x.fullDeltaIdr-(x.gap-n)*x.netIdr
    const n=x.minimumToBeat
    requireRule(x.deltaIdr===diff(x.extraSold) && (n===null?diff(x.gap)<=0:n>=0&&n<=x.gap&&diff(n)>0&&(n===0||diff(n-1)<=0)),'CROSSOVER')
  }
  if(c){
    const a=get(c.baseRef)
    requireRule(a?.status==='WITHIN_LIMIT' && a.total===c.lowerTotal+1 && c.releasedIdr>0 && c.releasedIdr<=a.amount,'CASH_STEP')
  }
  return true
}
