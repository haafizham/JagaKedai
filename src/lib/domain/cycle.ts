import { commitments, integer, requireValue, unique, requirements, rhu, type Counts, type Policy } from './supply'
import { charges, type Catalog } from './menu'
import type { Valuation } from './valuation'

export type Cycle = Catalog & {
  store: { cashBalanceIdr: number }
  cycleCase: { platform: string; fixedCycleCostIdr: number; extraVariablePerPreparedIdr: number }
}
type Inventory = { qty: number; used: number; left: number; total: number; usedIdr: number; leftIdr: number }

function sales(target: Counts, soldBps: number, policy?: Policy) {
  integer(soldBps, 0, 10000)
  const sold: Counts = Object.create(null)
  if (!policy) {
    for (const [sku, n] of Object.entries(target)) sold[sku] = Math.floor(n * soldBps / 10000)
    return { sold, mandatory: {} as Counts, contractIdr: 0 }
  }
  const mandatory = commitments(policy, target)
  const regular = saleOrder(target, mandatory)
  for (const sku of Object.keys(target)) sold[sku] = mandatory[sku] ?? 0
  for (const item of regular.slice(0, Math.floor(regular.length * soldBps / 10000))) sold[item.sku]!++
  const contractIdr = policy.commitments.reduce((s, c) => s + c.committedPortions * c.netPerPortionIdr, 0)
  return { sold, mandatory, contractIdr }
}

export function saleOrder(target: Counts, mandatory: Counts) {
  const regular: { sku: string; index: number; count: number }[] = []
  for (const [sku, n] of Object.entries(target)) {
    const count = n - (mandatory[sku] ?? 0)
    for (let index = 1; index <= count; index++) regular.push({ sku, index, count })
  }
  return regular.sort((a, b) => a.index * b.count - b.index * a.count || (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0))
}

// Opening stock is valued once. Cash is the current balance, already net of paid orders.
export function project(k: Cycle, target: Counts, v: Valuation, soldBps: number, policy?: Policy) {
  const { rows, prepared, policy: effective } = requirements(k, target, { policy })
  const inventory: Record<string, Inventory> = Object.create(null)
  let materialsIdr = 0, carryIdr = 0
  for (const sku of Object.keys(v.bought)) requireValue(rows[sku], 'UNKNOWN_STOCK')
  for (const i of k.ingredients) {
    const purchase = v.bought[i.sku]
    const qty = i.stock + (purchase?.qty ?? 0), total = i.openingValueIdr + (purchase?.value ?? 0)
    const used = rows[i.sku]!.need
    requireValue(qty >= used && (qty > 0 || total === 0), 'INSUFFICIENT_STOCK')
    const usedIdr = qty ? rhu(BigInt(total) * BigInt(used), BigInt(qty)) : 0
    inventory[i.sku] = { qty, used, left: qty - used, total, usedIdr, leftIdr: total - usedIdr }
    materialsIdr += usedIdr
    carryIdr += total - usedIdr
  }
  const { sold, mandatory, contractIdr } = sales(target, soldBps, effective)
  const channel = unique(k.listings.filter(l => l.active && l.platform === k.cycleCase.platform), l => l.menu)
  const contributions: Counts = Object.create(null)
  let unsold = prepared, netIdr = contractIdr
  for (const [sku, count] of Object.entries(sold)) {
    const regular = count - (mandatory[sku] ?? 0)
    const listing = channel.get(sku)
    requireValue(listing || target[sku] === mandatory[sku] || !target[sku], 'NO_BASIS')
    contributions[sku] = regular ? regular * charges(listing!).netIdr : 0
    netIdr += contributions[sku]
    unsold -= count
  }
  const extraIdr = integer(integer(k.cycleCase.extraVariablePerPreparedIdr) * prepared)
  const fixedCycleCostIdr = integer(k.cycleCase.fixedCycleCostIdr)
  const cashAfterPOIdr = integer(k.store.cashBalanceIdr) - (v.spend - v.paid)
  return {
    prepared, sold, unsold, netIdr, contractIdr, contributions, inventory, materialsIdr, carryIdr,
    extraIdr, fixedCycleCostIdr, cashAfterPOIdr, resultIdr: netIdr - materialsIdr - extraIdr - fixedCycleCostIdr
  }
}
