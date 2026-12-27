import { reconcile } from './ledger'
import type { Plan } from './check-plan'
import { shortages, solve, work } from './procurement'
import { current, projection, type Basis } from './projection'
import type { Limits, SearchInput } from './recovery'
import { requirements } from './supply'

type Snapshot = Omit<SearchInput, 'recovery'> & Partial<Pick<SearchInput, 'recovery'>>
type Strategy = ReturnType<typeof projection> & {
  suppliers: string[]; amount: number; freeAfter: number; add: number; total: number; plan?: Plan
}
type Comparison = {
  status: 'READY' | 'PREVIEW_ONLY' | 'NO_BASIS' | 'NO_FEASIBLE_OPTION' | 'SEARCH_LIMIT' | 'LOCKED_CONTEXT_REQUIRED'
  rows: Strategy[]; bestResult?: Strategy; basis: Basis
}

// One cheapest basket per allowed subset, same target, clock, ledger, prices and channel throughout.
export function compareSuppliers(k: Snapshot, basis: Basis, limits: Limits = {}): Comparison {
  const end = performance.now() + 5000
  const b = work(limits.maxVisits, () => performance.now() >= end || !!limits.expired?.())
  const stop = (status: Comparison['status']): Comparison => ({ status, rows: [], basis })
  if (!current(basis, k.basisRev) || k.suppliers.length > 4) return stop('NO_BASIS')
  let ledger
  try {
    ledger = reconcile(k)
  } catch (error) {
    if (error instanceof RangeError || error instanceof TypeError) return stop('LOCKED_CONTEXT_REQUIRED')
    throw error
  }
  const { cash, retained, excluded } = ledger
  const d = requirements(k, k.targetPortions, { orders: retained })
  const q = shortages(d)
  const market = { suppliers: k.suppliers, catalog: k.catalog, now: k.now, deadline: d.deadline, excluded }
  const allowed = k.suppliers.map(s => s.code).filter(s => !excluded.includes(s))
  const seen = new Set<string>(), rows: Strategy[] = []
  const needsPurchase = Object.values(q).some(Boolean)
  for (let mask = needsPurchase ? 1 : 0; mask < (needsPurchase ? 2 ** allowed.length : 1); mask++) {
    if (b.expired()) return stop('SEARCH_LIMIT')
    const skip = allowed.filter((_, i) => !(mask & (1 << i)))
    const result = solve({ ...market, excluded: excluded.concat(skip) }, q, b)
    if (result.status === 'SEARCH_LIMIT') return stop('SEARCH_LIMIT')
    if (result.status === 'UNSUPPORTED_SCOPE') return stop('NO_BASIS')
    const plan = result.plan
    if (!plan && result.status !== 'NO_PURCHASE') continue
    const newIdr = plan?.totalIdr ?? 0
    if (newIdr > cash.free) continue
    const amount = newIdr + cash.held + cash.paid
    const add = Math.max(0, amount - (k.recovery?.budgetLimitIdr ?? 1_000_000_000))
    if (amount > 1_000_000_000 || (add && !k.recovery?.policy.allowBudgetPreview)) continue
    const signature = JSON.stringify(plan?.lines ?? [])
    if (seen.has(signature)) continue
    seen.add(signature)
    const suppliers = [...Object.keys(plan?.itemsBySupplierIdr ?? {}), ...retained.map(o => o.lines[0]!.supplier)].sort()
    try {
      rows.push({ suppliers, plan, amount, total: d.prepared, freeAfter: cash.free - newIdr, add,
        ...projection(k, k.targetPortions, market, plan, retained, basis.lossBps) })
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      return stop(error.message === 'LOCKED_CONTEXT_REQUIRED' ? error.message : 'NO_BASIS')
    }
  }
  if (b.expired()) return stop('SEARCH_LIMIT')
  rows.sort((a,b) => a.amount - b.amount || b.fullIdr - a.fullIdr)
  const bestResult = rows.filter(row => !row.add).sort((a,b) => b.fullIdr - a.fullIdr)[0]
  return { status: bestResult ? 'READY' : rows.length ? 'PREVIEW_ONLY' : 'NO_FEASIBLE_OPTION', rows, bestResult, basis }
}
