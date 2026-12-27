import { integer, portions, requireValue, type Counts } from './supply'
import { searchRecovery, type Candidate, type Limits, type SearchInput } from './recovery'
import { projection, current, type Basis } from './projection'
export { compareSuppliers } from './strategies'

type Row = Candidate & ReturnType<typeof projection> & { lostPortions: number }
type Search = ReturnType<typeof searchRecovery>
const range = 100_000_000_000

export function crossover(gap: number, netIdr: number, fullDeltaIdr: number) {
  integer(gap, 1, 500)
  integer(fullDeltaIdr, -range, range)
  if (!Number.isSafeInteger(netIdr) || netIdr <= 0 || netIdr > 10_000_000) return null
  const curve = Array.from({ length: gap + 1 }, (_, sold) =>
    integer(fullDeltaIdr - (gap - sold) * netIdr, -range, range))
  const first = curve.findIndex(delta => delta > 0)
  return { curve, minimumToBeat: first < 0 ? null : first }
}

function keep(a: Row, b: Row) {
  return b.total - a.total || a.amount - b.amount || b.fullIdr - a.fullIdr
}
function select(rows: Row[], target: number, priority: string) {
  const within = rows.filter(r => !r.add)
  const capacity = within.toSorted(keep)[0]
  const first = within.toSorted((a, b) => {
    if (priority === 'LOWEST_SPEND') return a.amount - b.amount || keep(a,b)
    if (priority === 'CYCLE_RESULT') return b.fullIdr - a.fullIdr || keep(a,b)
    return keep(a,b)
  })[0]
  const higher = rows.filter(r => r.add && r.total > (capacity?.total ?? 0))
    .sort((a,b) => a.add - b.add || keep(a,b))[0]
  const full = rows.find(r => r.total === target)
  const cards = [...new Set([first, higher, full].filter((r): r is Row => !!r))]
  return { first, capacity, higher, cards }
}

export function changedMenu(from: Counts, to: Counts) {
  const keys = [...new Set([...Object.keys(from), ...Object.keys(to)])]
  const changed = keys.filter(s => (from[s] ?? 0) !== (to[s] ?? 0))
  return changed.length === 1 ? changed[0] : undefined
}

// Both inputs are selected from the same exhaustive search and projection basis.
function incrementFor(a: Row, b: Row, limit: number) {
  const menu = changedMenu(a.portions, b.portions)
  if (!menu || a.basisRev !== b.basisRev || a.committed !== b.committed) return null
  const gap = b.total - a.total, netIdr = b.net[menu]!
  if (gap < 1 || (a.net[menu] !== undefined && a.net[menu] !== netIdr)) return null
  const fullDeltaIdr = b.fullIdr - a.fullIdr
  const crossing = crossover(gap, netIdr, fullDeltaIdr)
  if (!crossing) return null
  const { minimumToBeat, curve } = crossing
  const extraSold = minimumToBeat ?? gap
  return { menu, gap, netIdr, fullDeltaIdr, minimumToBeat, extraSold, deltaIdr: curve[extraSold]!,
    curve, spendingIdr: b.amount - a.amount, raiseIdr: b.add, unusedIdr: limit - a.amount,
    costDeltaIdr: b.costIdr - a.costIdr }
}
function cashFor(base: Row, rows: Row[]) {
  const lower = rows.flatMap(row => {
    if (row.total !== base.total - 1 || row.add || row.amount >= base.amount) return []
    const menu = changedMenu(base.portions, row.portions)
    if (!menu) return []
    return [{ menu, lowerTotal: row.total, lowerAmount: row.amount, releasedIdr: base.amount - row.amount,
      fullLostIdr: base.fullIdr - row.fullIdr, carryDeltaIdr: row.carryIdr - base.carryIdr }]
  })
  return lower.sort((a,b) => b.releasedIdr - a.releasedIdr || a.fullLostIdr - b.fullLostIdr ||
    (a.menu < b.menu ? -1 : a.menu > b.menu ? 1 : 0))[0] ?? null
}

function option(row: Row, priority: string, sourceRefs: string[], optionRef: string) {
  const { basisRev, portions, total, amount, add, freeAfter, committed, fullIdr, lowIdr,
    breakEven, proposedLimitIdr, status } = row
  return { optionRef, basisRev, portions, total, amount, add, freeAfter, committed, fullIdr, lowIdr,
    breakEven, proposedLimitIdr, priority, status, sourceRefs }
}
type Signals = {
  basisRev: number; sourceRefs: string[]; reason: 'COMPARABLE' | 'NO_PAIR' | 'OUTSIDE_SCOPE'
  increment: null | { baseRef: string; higherRef: string; menu: string; gap: number; netIdr: number
    fullDeltaIdr: number; minimumToBeat: number | null; extraSold: number; deltaIdr: number }
  cashStep: null | { baseRef: string; lowerTotal: number; releasedIdr: number; fullLostIdr: number }
}
type Analysis = {
  report: SearchInput['recovery'] & { basisRev: number; status: Search['status']; exhaustive: boolean
    evaluated: number; options: ReturnType<typeof option>[]; signals?: Signals }
  rows: Row[]; cash: ReturnType<typeof cashFor>; increment: ReturnType<typeof incrementFor>
  scope: Pick<Search, 'floors' | 'suggestions' | 'reason' | 'late' | 'deadline'>
  version: '3.3.0'; basis: Basis
}

export function analyze(k: SearchInput, basis: Basis, limits: Limits = {}): Analysis {
  const until = performance.now() + 5000
  const expired = () => performance.now() >= until || !!limits.expired?.()
  const search = searchRecovery(k, { ...limits, expired })
  const { policy, budgetLimitIdr } = structuredClone(k.recovery)
  const { basisRev, status, exhaustive, evaluated, floors, suggestions, reason, late, deadline } = search
  const report: Analysis['report'] = { policy, budgetLimitIdr, basisRev, status, exhaustive, evaluated, options: [] }
  const result: Analysis = { version: '3.3.0', basis: structuredClone(basis), report, scope: { floors, suggestions, reason, late, deadline },
    rows: [], increment: null, cash: null }
  function stop(code: Search['status']) {
    report.status = code
    report.exhaustive = false
    return result
  }
  if (!search.rows.length) return result
  if (!current(basis, basisRev)) return stop('NO_BASIS')
  const retained = k.ledger.filter(o => !o.replaceable)
  const market = { suppliers: k.suppliers, catalog: k.catalog, now: k.now, excluded: k.excluded, deadline: deadline! }
  const rows: Row[] = []
  try {
    for (const row of search.rows) {
      if (expired()) return stop('SEARCH_LIMIT')
      rows.push({ ...row, lostPortions: k.initialPortions - row.total,
        ...projection(k, row.portions, market, row.plan, retained, basis.lossBps) })
    }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return stop(error.message === 'LOCKED_CONTEXT_REQUIRED' ? error.message : 'NO_BASIS')
  }
  const { first, capacity, higher, cards } = select(rows, portions(k.targetPortions), policy.priority)
  if (expired()) return stop('SEARCH_LIMIT')
  result.rows = rows
  const sourceRefs = basis.sourceRefs.slice()
  const ref = (row: Row) => basis.setRef + '_r' + basisRev + '_' + rows.indexOf(row)
  report.options = cards.map(row => option(row, policy.priority, sourceRefs, ref(row)))
  if (status !== 'READY' || !first) return result
  const baseRef = ref(first)
  const x = result.increment = first === capacity && higher ? incrementFor(first, higher, budgetLimitIdr) : null
  const c = result.cash = cashFor(first, rows)
  report.signals = { basisRev, sourceRefs, reason: x ? 'COMPARABLE' : higher && first === capacity ? 'OUTSIDE_SCOPE' : 'NO_PAIR',
    increment: x && higher ? { baseRef, higherRef: ref(higher), menu: x.menu, gap: x.gap, netIdr: x.netIdr,
      fullDeltaIdr: x.fullDeltaIdr, minimumToBeat: x.minimumToBeat, extraSold: x.extraSold, deltaIdr: x.deltaIdr } : null,
    cashStep: c && { baseRef, lowerTotal: c.lowerTotal, releasedIdr: c.releasedIdr, fullLostIdr: c.fullLostIdr } }
  requireValue(report.options.length <= 3)
  return result
}
