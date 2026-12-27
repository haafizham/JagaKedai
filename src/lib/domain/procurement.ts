import { available, integer, portions, requireValue, requirements, type Context, type Counts, type Kitchen } from './supply'
import { checkPlan, validateMarket, type Line, type Market, type Plan } from './check-plan'

export function work(maxVisits = 2_000_000, expired = () => false) {
  return { remaining: integer(maxVisits, 0, 2_000_000), expired }
}
type Work = ReturnType<typeof work>
const limitReached = Symbol('SEARCH_LIMIT')
function visit(b: Work) {
  if (b.remaining <= 0 || b.expired()) throw limitReached
  b.remaining--
}
type State = { thresholds: number[]; cost: number; lines: Line[]; sequence: number[] }
function lex(a: number[], b: number[]) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!
  return a.length - b.length
}
function rank(a: State, b: State) {
  if (a.cost !== b.cost) return a.cost - b.cost
  const used = (s: State) => s.thresholds.flatMap((x, i) => x < 0 ? [] : [i])
  const left = used(a), right = used(b)
  return left.length - right.length || a.lines.length - b.lines.length || lex(left, right) || lex(a.sequence, b.sequence)
}
type Result = {
  status: 'OK' | 'NO_PURCHASE' | 'INFEASIBLE_IN_SCOPE' | 'UNSUPPORTED_SCOPE' | 'SEARCH_LIMIT' | 'OVER_LIMIT'
  plan?: Plan; deficits?: Counts; minimums?: string[]; audit?: ReturnType<typeof checkPlan>
}
export function solve(m: Market, q: Counts, b = work()): Result {
  try {
    return search(m, q, b)
  } catch (error) {
    if (error === limitReached) return { status: 'SEARCH_LIMIT' }
    if (error instanceof RangeError && error.message === 'UNSUPPORTED_SCOPE') return { status: 'UNSUPPORTED_SCOPE' }
    throw error
  }
}
function search(m: Market, q: Counts, b: Work): Result {
  const { suppliers } = validateMarket(m, q)
  const keys = Object.keys(q).filter(k => q[k]).sort()
  if (!keys.length) return { status: 'NO_PURCHASE' }
  const list = m.suppliers.toSorted((a, b) => a.order - b.order)
  const allowed = list.filter(s => !m.excluded?.includes(s.code) && (m.now ?? 0) + s.leadTimeHours <= m.deadline)
  const deficits: Counts = Object.create(null)
  const choices = keys.map(sku => {
    const rows = allowed.flatMap(s => m.catalog.filter(o => o.supplier === s.code && o.ingredient === sku && o.stockPacks >= o.moqPacks))
    const missing = q[sku]! - rows.reduce((n, o) => n + o.stockPacks * o.packSize, 0)
    if (missing > 0) deficits[sku] = missing
    return rows
  })
  if (Object.keys(deficits).length) return { status: 'INFEASIBLE_IN_SCOPE', deficits }
  const init: State = { thresholds: list.map(() => -1), cost: 0, lines: [], sequence: [] }
  let states = new Map([['', init]])
  for (const [index, sku] of keys.entries()) {
    const rows = choices[index]!, need = q[sku]!
    const next = new Map<string, State>()
    // At a fixed prefix only supplier usage and outstanding minimums affect later costs.
    function expand(i: number, units: number, lines: Line[]) {
      visit(b)
      const row = rows[i]
      if (row) {
        expand(i + 1, units, lines)
        const max = Math.min(row.stockPacks, Math.max(row.moqPacks, Math.ceil(need / row.packSize)))
        for (let packs = row.moqPacks; packs <= max; packs++) {
          expand(i + 1, units + packs * row.packSize, [...lines, { ...row, packs, costIdr: packs * row.packPriceIdr }])
        }
        return
      }
      if (units < need) return
      for (const prev of states.values()) {
        visit(b)
        let cost = prev.cost
        const thresholds = prev.thresholds.slice(), sequence = prev.sequence.slice()
        for (const l of lines) {
          const s = suppliers.get(l.supplier)!, j = list.indexOf(s), old = thresholds[j]!
          cost += l.costIdr + (old < 0 ? s.shippingFeeIdr : 0)
          thresholds[j] = Math.min(s.minOrderIdr, Math.max(0, old) + l.costIdr)
          sequence.push(s.order, l.packs)
        }
        sequence.push(-1)
        const key = thresholds.join(','), best = next.get(key)
        if (best && best.cost < cost) continue
        const state = { cost, thresholds, sequence, lines: prev.lines.concat(lines) }
        if (!best || rank(state, best) < 0) next.set(key, state)
      }
    }
    expand(0, 0, [])
    states = next
  }
  let winner: State | undefined
  const blockers = new Set<string>()
  for (const state of states.values()) {
    visit(b)
    const unmet = list.filter((s, i) => state.thresholds[i]! >= 0 && state.thresholds[i]! < s.minOrderIdr)
    if (unmet.length) unmet.forEach(s => blockers.add(s.code))
    else if (!winner || rank(state, winner) < 0) winner = state
  }
  if (!winner) return { status: 'INFEASIBLE_IN_SCOPE', minimums: [...blockers].sort() }
  if (winner.cost > 1_000_000_000) return { status: 'OVER_LIMIT' }
  const itemsBySupplierIdr: Counts = Object.create(null)
  for (const l of winner.lines) itemsBySupplierIdr[l.supplier] = (itemsBySupplierIdr[l.supplier] ?? 0) + l.costIdr
  const shippingIdr = winner.cost - Object.values(itemsBySupplierIdr).reduce((a, c) => a + c, 0)
  const plan = { lines: winner.lines, itemsBySupplierIdr, shippingIdr, totalIdr: winner.cost }
  return { status: 'OK', plan, audit: checkPlan(m, q, plan, 1_000_000_000) }
}

type Comparison = {
  reason: Result['status'] | 'NO_SINGLE' | 'OVER_BUDGET'
  primary?: Result
  primaryAffordable: boolean | null
  single?: Plan
  singleAvailable: boolean | null
  singleAffordable: boolean | null
  singleAudit?: ReturnType<typeof checkPlan>
  differenceIdr: number | null
}

export function compare(m: Market, q: Counts, limit: number, b = work()): Comparison {
  integer(limit, -2_000_000_000)
  const primary = solve(m, q, b)
  // A physical plan can exceed the budget. Null means unavailable or not evaluated.
  const primaryAffordable = primary.plan ? primary.plan.totalIdr <= limit : null
  const none = { primaryAffordable, singleAvailable: null, singleAffordable: null, differenceIdr: null }
  if (!primary.plan) return { ...none, reason: primary.status }
  let single: Plan | undefined
  for (const s of m.suppliers.toSorted((a, b) => a.order - b.order)) {
    if (m.excluded?.includes(s.code)) continue
    const result = solve({ ...m, excluded: m.suppliers.filter(o => o !== s).map(o => o.code) }, q, b)
    if (result.status === 'SEARCH_LIMIT') return { ...none, reason: result.status }
    if (result.plan && (!single || result.plan.totalIdr < single.totalIdr ||
      (result.plan.totalIdr === single.totalIdr && result.plan.lines.length < single.lines.length))) single = result.plan
  }
  if (!single) return {
    ...none, primary, singleAvailable: false, reason: primaryAffordable ? 'NO_SINGLE' : 'OVER_BUDGET'
  }
  const singleAffordable = single.totalIdr <= limit
  const comparison = {
    primary, primaryAffordable, single, singleAvailable: true, singleAffordable,
    singleAudit: checkPlan(m, q, single, 1_000_000_000)
  }
  if (!primaryAffordable || !singleAffordable) return { ...comparison, differenceIdr: null, reason: 'OVER_BUDGET' }
  return { ...comparison, reason: 'OK', differenceIdr: single.totalIdr - primary.plan.totalIdr }
}

export function shortages(d: ReturnType<typeof requirements>): Counts {
  return Object.fromEntries(Object.entries(d.rows).map(([sku, r]) => [sku, r.short]))
}

// One array per menu, one catalog margin per active listing. Missing basis excludes the menu.
export function reducePortions(k: Kitchen, m: Market, target: Counts, margins: Record<string, (number | null)[]>,
  limit: number, ctx: Context = {}, b = work()) {
  requireValue(!ctx.policy && !k.recovery, 'EVENT_REQUIRES_POLICY_SEARCH')
  integer(limit, -2_000_000_000)
  const context = { ...ctx, safety: false }
  const full = requirements(k, target, context)
  requireValue(full.deadline === m.deadline)
  const market = { ...m, catalog: available(m.catalog, ctx.orders) }
  const keys = Object.keys(target).sort()
  const choices: string[] = []
  const cache = new Map<string, Result>()
  const counts: Counts = Object.fromEntries(keys.map(key => [key, 0]))
  let plan: Plan | undefined
  type Step = { key: string; add: number; numerator: bigint; denominator: bigint; plan?: Plan }
  for (; ;) {
    let choice: Step | undefined
    for (const key of keys) {
      const add = Math.min(5, target[key]! - counts[key]!)
      const values = margins[key]
      if (!add || !values?.length || values.includes(null)) continue
      const sum = values.reduce<bigint>((n, v) => n + BigInt(integer(v!, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)), BigInt(0))
      if (sum <= 0) continue
      const d = requirements(k, { ...counts, [key]: counts[key]! + add }, context)
      const q = shortages(d)
      const keyQ = JSON.stringify(q)
      if (b.expired()) return { status: 'SEARCH_LIMIT' }
      const result = cache.get(keyQ) ?? solve(market, q, b)
      cache.set(keyQ, result)
      if (result.status === 'INFEASIBLE_IN_SCOPE' || result.status === 'OVER_LIMIT') continue
      if (!['OK', 'NO_PURCHASE'].includes(result.status)) return { status: result.status }
      const cost = result.plan?.totalIdr ?? 0
      if (cost > limit) continue
      const numerator = sum * BigInt(add)
      const denominator = BigInt(values.length) * BigInt(Math.max(1, cost - (plan?.totalIdr ?? 0)))
      if (!choice || numerator * choice.denominator > choice.numerator * denominator)
        choice = { key, add, numerator, denominator, plan: result.plan }
    }
    if (!choice) break
    choices.push(choice.key)
    counts[choice.key]! += choice.add
    plan = choice.plan
  }
  const prepared = Object.values(counts).some(Boolean) ? portions(counts) : 0
  const lost = full.prepared - prepared
  const audit = plan ? checkPlan(market, shortages(requirements(k, counts, context)), plan, limit) : undefined
  return {
    status: prepared ? (plan ? 'OK' : 'NO_PURCHASE') : 'NO_PORTIONS', portions: counts, choices, lost, prepared, plan,
    audit, removed: keys.filter(k => target[k] && !counts[k]),
    risks: prepared ? [...(lost ? ['REDUCED_PORTIONS'] : []), 'NO_SAFETY', ...(audit?.risks ?? [])] : []
  }
}
