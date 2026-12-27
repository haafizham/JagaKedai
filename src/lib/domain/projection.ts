import { bp, commitments, integer, requireValue, type Counts } from './supply'
import { project, saleOrder, type Cycle } from './cycle'
import { valuation } from './valuation'
import type { Market, Plan } from './check-plan'
import type { Entry } from './ledger'

export type Basis = { basisRev: number; setRef: string; sourceRefs: string[]; lossBps: number; sales: string }

export function current(basis: Basis, rev: number) {
  return basis.basisRev === rev && basis.sales === 'SINGLE_FIXED' && typeof basis.setRef === 'string' &&
    /^[A-Za-z0-9_-]{1,60}$/.test(basis.setRef) &&
    basis.sourceRefs.length > 0 && basis.sourceRefs.length <= 100 &&
    new Set(basis.sourceRefs).size === basis.sourceRefs.length &&
    basis.sourceRefs.every(ref => /^[A-Za-z0-9_-]{1,80}$/.test(ref))
}

// The material cost of all prepared portions is fixed throughout this sales curve.
// Overdue deliveries are separate inventory, unavailable for cooking in this cycle.
export function projection(k: Cycle, target: Counts, market: Market, plan: Plan | undefined,
  retained: Entry[], lossBps: number) {
  const late = retained.filter(o => o.status === 'CONFIRMED' && o.arrivalHour > market.deadline)
  const ready = retained.filter(o => !late.includes(o))
  const v = valuation(market, plan, ready)
  const full = project(k, target, v, 10000)
  const lateIdr = late.reduce((n, o) => n + o.totalIdr, 0)
  const cashAfterPOIdr = full.cashAfterPOIdr - late.reduce((n, o) => n + (o.paid ? 0 : o.totalIdr), 0)
  const carryIdr = full.carryIdr + lateIdr
  const lossIdr = bp(carryIdr, integer(lossBps, 0, 10000))
  const fullIdr = full.resultIdr - lossIdr
  const mandatory = k.recovery ? commitments(k.recovery.policy, target) : {}
  const order = saleOrder(target, mandatory)
  const regular = order.length, committed = full.prepared - regular
  const net: Counts = {}, mix: Counts = {}
  for (const [sku, n] of Object.entries(target)) {
    mix[sku] = mandatory[sku] ?? 0
    const count = n - mix[sku]
    if (count) {
      const unit = full.contributions[sku]! / count
      requireValue(Number.isSafeInteger(unit) && unit > 0, 'NO_BASIS')
      net[sku] = unit
    }
  }
  const costIdr = full.materialsIdr + full.extraIdr + full.fixedCycleCostIdr + lossIdr
  const results = [full.contractIdr - costIdr]
  for (const [i, sale] of order.entries()) results.push(results[i]! + net[sale.sku]!)
  requireValue(results[regular] === fullIdr && Number.isSafeInteger(fullIdr))
  const first = results.findIndex(n => n >= 0)
  const breakEven = first < 0 ? null : committed + first
  for (const item of order.slice(0, Math.max(0, first))) mix[item.sku]!++
  const low = k.recovery ? null : project(k, target, v, 8000)
  const lowCount = Math.floor(regular * 8 / 10)
  return {
    fullIdr, lowIdr: low ? low.resultIdr - lossIdr : results[lowCount]!,
    lowSold: low ? full.prepared - low.unsold : committed + lowCount,
    breakEven, thresholdMix: first < 0 ? null : mix, beforeIdr: first > 0 ? results[first - 1]! : null,
    atIdr: first < 0 ? null : results[first]!, regular, net, costIdr, carryIdr, lateIdr, lossIdr,
    survivingIdr: carryIdr - lossIdr, cashAfterPOIdr, materialsIdr: full.materialsIdr
  }
}
