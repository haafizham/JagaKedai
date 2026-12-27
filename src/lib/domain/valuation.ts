import { validateMarket, type Market, type Plan } from './check-plan'
import { available, integer, requireValue, rhu, settled, unique, validateOffer, type Offer, type Order } from './supply'

type Purchase = Offer & { packs: number }
export function allocate(lines: Purchase[], shipping: number) {
  integer(shipping)
  requireValue(lines.length)
  unique(lines, l => l.ingredient)
  const values = lines.map(l => {
    validateOffer(l)
    requireValue(l.supplier === lines[0]!.supplier)
    return integer(l.packs, l.moqPacks, l.stockPacks) * l.packPriceIdr
  })
  const subtotal = BigInt(integer(values.reduce((a, b) => a + b, 0), 1))
  const parts = values.map((v, i) => {
    const numerator = BigInt(v) * BigInt(shipping)
    return { i, sku: lines[i]!.ingredient, freight: Number(numerator / subtotal), rem: numerator % subtotal }
  })
  const rest = shipping - parts.reduce((a, p) => a + p.freight, 0)
  const priority = parts.toSorted((a, b) => a.rem === b.rem ? (a.sku < b.sku ? -1 : 1) : a.rem > b.rem ? -1 : 1)
  for (const p of priority.slice(0, rest)) p.freight++
  return parts.map(({ i, freight }) => ({ ...lines[i]!, freight, landedIdr: integer(values[i]! + freight) }))
}

type Basis = { source: 'INDICATIVE' | 'PURCHASE'; unitMilli: number }
// Pass the opening catalog and the independently checked new plan. A retained PO has its own freight.
export function valuation(m: Market, plan?: Plan, locked: Order[] = []) {
  const { suppliers } = validateMarket(m, {})
  const basis: Record<string, Basis> = Object.create(null)
  for (const o of available(m.catalog, locked)) {
    const s = suppliers.get(o.supplier)!
    if (m.excluded?.includes(s.code) || (m.now ?? 0) + s.leadTimeHours > m.deadline || o.stockPacks < o.moqPacks) continue
    const unitMilli = rhu(BigInt(o.packPriceIdr) * BigInt(1000), BigInt(o.packSize))
    if (!basis[o.ingredient] || basis[o.ingredient]!.unitMilli > unitMilli)
      basis[o.ingredient] = { source: 'INDICATIVE', unitMilli }
  }
  let paid = 0
  const landed = locked.flatMap(o => {
    requireValue(o.status === 'RECEIVED' || (o.status === 'CONFIRMED' && o.arrivalHour <= m.deadline), 'LOCKED_CONTEXT_REQUIRED')
    const items = allocate(o.lines, o.shippingFeeIdr)
    if (settled(o)) paid += items.reduce((n, l) => n + l.landedIdr, 0)
    return items
  })
  if (plan) {
    let total = 0, shipping = 0
    for (const s of m.suppliers) {
      const lines = plan.lines.filter(l => l.supplier === s.code)
      if (!lines.length) continue
      shipping += s.shippingFeeIdr
      for (const l of allocate(lines, s.shippingFeeIdr)) {
        total += l.landedIdr
        landed.push(l)
      }
    }
    requireValue(shipping === plan.shippingIdr && total === plan.totalIdr && total > 0, 'STALE_TOTAL')
  }
  const bought: Record<string, { qty: number; value: number }> = Object.create(null)
  let spend = 0
  for (const l of landed) {
    const row = bought[l.ingredient] ??= { qty: 0, value: 0 }
    row.qty = integer(row.qty + l.packs * l.packSize, 1, Number.MAX_SAFE_INTEGER)
    row.value = integer(row.value + l.landedIdr)
    spend = integer(spend + l.landedIdr)
  }
  for (const [sku, t] of Object.entries(bought)) {
    basis[sku] = { source: 'PURCHASE', unitMilli: rhu(BigInt(t.value) * BigInt(1000), BigInt(t.qty)) }
  }
  return { basis, landed, bought, spend, paid }
}
export type Valuation = ReturnType<typeof valuation>
