import { commitments, integer, portions, requirements, requireValue, unique, type Counts, type Policy } from './supply'
import { shortages, solve, work } from './procurement'
import { changes, reconcile } from './ledger'
import type { Market, Plan } from './check-plan'
import type { project } from './cycle'
export type { Entry } from './ledger'

type Rules = Policy & {
  flexibility: { menu: string; minimumRequiredPortions: number }[]
  priority: string; allowBudgetPreview: boolean
}
export type SearchInput = Parameters<typeof project>[0] & Parameters<typeof reconcile>[0] & {
  targetPortions: Counts; basisRev: number; now?: number
  recovery: { policy: Rules; budgetLimitIdr: number }
}
export type Candidate = {
  basisRev: number; portions: Counts; total: number; committed: number; short: Counts
  plan?: Plan; newIdr: number; amount: number; add: number; proposedLimitIdr: number
  freeAfter: number; status: 'WITHIN_LIMIT' | 'PREVIEW_ONLY'
  changes: ReturnType<typeof changes>; risks: string[]
}
const cap = 2048
function scope(k: SearchInput) {
  const { targetPortions: target, recovery: { policy, budgetLimitIdr } } = k
  integer(k.basisRev, 0, 2147483647)
  integer(budgetLimitIdr)
  integer(k.initialPortions, portions(target), 500)
  requireValue(['KEEP_PORTIONS', 'LOWEST_SPEND', 'CYCLE_RESULT'].includes(policy.priority))
  requireValue(typeof policy.allowBudgetPreview === 'boolean' && policy.flexibility.length <= 8 && policy.commitments.length <= 32)
  const keys = Object.keys(target).sort(), mandatory = commitments(policy, target)
  const floors = { ...target }
  const flexible = unique(policy.flexibility, f => f.menu)
  for (const [sku, f] of flexible) {
    requireValue(Object.hasOwn(target, sku))
    floors[sku] = Math.max(mandatory[sku] ?? 0, integer(f.minimumRequiredPortions, 0, target[sku]!))
  }
  // Saturate immediately on crossing the cap. Never use a truncated product as an exact count.
  function count(skip?: string) {
    let n = 1
    for (const sku of keys) if (sku !== skip) {
      n *= target[sku]! - floors[sku]! + 1
      if (n > cap) return n
    }
    return n
  }
  const combinations = count(), suggestions: Counts = {}
  if (combinations > cap) for (const sku of flexible.keys()) {
    const width = Math.floor(cap / count(sku))
    if (width) suggestions[sku] = Math.max(floors[sku]!, target[sku]! + 1 - width)
  }
  return { keys, floors, suggestions, over: combinations > cap,
    committed: Object.values(mandatory).reduce((n, v) => n + v, 0) }
}

type Question = { kind: string; owner: boolean; runRev: number; questionId: string; constraintSetRef: string }
type Answer = { runRev: number; questionId: string; narrowScope: { menu: string; basisRev: number; newFloor: number } }

export function narrowScope(k: SearchInput, q: Question, a: Answer, constraintSetRef: string) {
  const { menu, basisRev, newFloor } = a.narrowScope
  requireValue(q.owner === true && q.kind === 'LIMIT' && q.questionId && q.questionId === a.questionId &&
    q.runRev === a.runRev && k.basisRev === basisRev && constraintSetRef && constraintSetRef !== q.constraintSetRef,
    'STALE_OR_FORBIDDEN')
  const { floors } = scope(k)
  const input = structuredClone(k)
  const f = input.recovery.policy.flexibility.find(f => f.menu === menu)
  requireValue(f)
  f.minimumRequiredPortions = integer(newFloor, floors[menu]! + 1, k.targetPortions[menu]!)
  return { input, constraintSetRef, scope: scope(input) }
}

export type Limits = { maxVisits?: number; expired?: () => boolean }
type Outcome = {
  status: 'READY' | 'PREVIEW_ONLY' | 'SEARCH_LIMIT' | 'NO_FEASIBLE_OPTION' | 'DEADLINE' |
    'INSUFFICIENT_CASH' | 'LOCKED_CONTEXT_REQUIRED' | 'NO_BASIS'
  basisRev: number; floors: Counts; suggestions: Counts; rows: Candidate[]; evaluated: number; exhaustive: boolean
  deadline?: number; late?: string[]; reason?: string
  cashGap?: { total: number; held: number; newIdr: number; missingIdr: number }
}

export function searchRecovery(k: SearchInput, limits: Limits = {}): Outcome {
  const until = performance.now() + 5000
  const budget = work(limits.maxVisits, () => performance.now() >= until || !!limits.expired?.())
  const { keys, floors, suggestions, over, committed } = scope(k)
  const result: Outcome = { status: 'SEARCH_LIMIT', basisRev: k.basisRev, floors, suggestions,
    rows: [], evaluated: 0, exhaustive: false }
  const stop = (status: Outcome['status'], reason?: string): Outcome => ({ ...result, status, reason })
  const target = k.targetPortions, { budgetLimitIdr, policy } = k.recovery
  let full
  try {
    full = requirements(k, target)
  } catch (error) {
    if (error instanceof RangeError && error.message === 'DEADLINE') return stop('DEADLINE')
    throw error
  }
  result.deadline = full.deadline
  if (over) return stop('SEARCH_LIMIT', 'COMPOSITIONS')
  let ledger
  try {
    ledger = reconcile(k)
    result.late = requirements(k, target, { orders: ledger.retained }).late
  } catch (error) {
    if (error instanceof RangeError || error instanceof TypeError) return stop('LOCKED_CONTEXT_REQUIRED')
    throw error
  }
  const { cash, retained, excluded } = ledger
  const market: Market = { suppliers: k.suppliers, catalog: k.catalog, deadline: full.deadline, now: k.now, excluded }
  // Market, prices, reservations, exclusions and inventory are fixed within this call only.
  const cache = new Map<string, ReturnType<typeof solve>>()
  const rows: Candidate[] = [], mix = { ...target }
  let within = false, affordable = false
  do {
    if (budget.expired()) return stop('SEARCH_LIMIT', 'TIME')
    if (!Object.values(mix).some(Boolean)) break
    const d = requirements(k, mix, { orders: retained }), short = shortages(d)
    const key = JSON.stringify(short)
    const solution = cache.get(key) ?? solve(market, short, budget)
    if (solution.status === 'SEARCH_LIMIT') return stop('SEARCH_LIMIT', budget.remaining ? 'TIME' : 'VISITS')
    if (solution.status === 'UNSUPPORTED_SCOPE') return stop('NO_BASIS', solution.status)
    cache.set(key, solution)
    result.evaluated++
    if (solution.status !== 'OK' && solution.status !== 'NO_PURCHASE') continue
    const { plan, audit } = solution, newIdr = plan?.totalIdr ?? 0
    const amount = cash.paid + cash.held + newIdr
    if (amount > 1_000_000_000) continue
    const freeAfter = cash.free - newIdr, add = Math.max(0, amount - budgetLimitIdr)
    if (freeAfter < 0) {
      if (!result.cashGap || result.cashGap.missingIdr > -freeAfter)
        result.cashGap = { total: d.prepared, held: cash.held, newIdr, missingIdr: -freeAfter }
      continue
    }
    affordable = true
    if (add && !policy.allowBudgetPreview) continue
    if (!add) within = true
    rows.push({ basisRev: k.basisRev, portions: { ...mix }, total: d.prepared, committed, short, plan,
      newIdr, amount, add, proposedLimitIdr: budgetLimitIdr + add, freeAfter,
      status: add ? 'PREVIEW_ONLY' : 'WITHIN_LIMIT', changes: changes(ledger, market, plan),
      risks: [...(audit?.risks ?? []), ...(d.late.length ? ['LATE_INBOUND'] : []),
        ...(d.prepared < k.initialPortions ? ['REDUCED_PORTIONS'] : []), ...(add ? ['RAISE_LIMIT'] : [])] })
  } while (advance())

  function advance() {
    for (let i = keys.length - 1; i >= 0; i--) {
      const key = keys[i]!
      if (mix[key]! > floors[key]!) {
        mix[key]!--
        return true
      }
      mix[key] = target[key]!
    }
    return false
  }
  if (budget.expired()) return stop('SEARCH_LIMIT', 'TIME')
  const status = within ? 'READY' : rows.length ? 'PREVIEW_ONLY' :
    !affordable && result.cashGap ? 'INSUFFICIENT_CASH' : 'NO_FEASIBLE_OPTION'
  return { ...result, rows, status, exhaustive: true }
}
