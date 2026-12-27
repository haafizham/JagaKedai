import { arrival, integer, offerId, requireValue, unique, validateOffer, type Counts, type Offer } from './supply'

export type Supplier = { code: string; order: number; shippingFeeIdr: number; minOrderIdr: number; leadTimeHours: number }
export type Market = { catalog: Offer[]; suppliers: Supplier[]; deadline: number; now?: number; excluded?: string[] }
export type Line = Offer & { packs: number; costIdr: number }
export type Plan = { lines: Line[]; shippingIdr: number; totalIdr: number; itemsBySupplierIdr: Counts }

export function validateMarket(m: Market, q: Counts) {
  requireValue(m.suppliers.length <= 4, 'UNSUPPORTED_SCOPE')
  integer(m.now ?? 0)
  integer(m.deadline, 0, 72)
  unique(m.suppliers, s => String(s.order))
  const suppliers = unique(m.suppliers, s => s.code)
  for (const s of m.suppliers) {
    integer(s.order, 0, 3)
    integer(s.minOrderIdr)
    integer(s.shippingFeeIdr)
    integer(s.leadTimeHours, 1, 168)
  }
  for (const code of m.excluded ?? []) requireValue(suppliers.has(code))
  const catalog = unique(m.catalog, offerId)
  const counts = new Map<string, number>()
  for (const o of m.catalog) {
    validateOffer(o)
    requireValue(suppliers.has(o.supplier))
    counts.set(o.ingredient, (counts.get(o.ingredient) ?? 0) + 1)
    requireValue(counts.get(o.ingredient)! <= 2, 'UNSUPPORTED_SCOPE')
  }
  for (const n of Object.values(q)) integer(n, 0, 2_000_000_000)
  return { suppliers, catalog }
}

// Audit an untrusted preview against the server's demand and remaining capacities.
// No search states, selected subtotals or prices from the preview are trusted.
export function checkPlan(m: Market, q: Counts, plan: Plan, limit: number) {
  const { suppliers, catalog } = validateMarket(m, q)
  requireValue(plan.lines.length > 0 && plan.lines.length <= catalog.size)
  unique(plan.lines, offerId)
  const goods: Counts = Object.create(null), units: Counts = Object.create(null)
  let shipping = 0, total = 0
  for (const line of plan.lines) {
    const o = catalog.get(offerId(line)), s = suppliers.get(line.supplier)
    const sku = line.ingredient
    requireValue(o && s && Object.hasOwn(q, sku) && q[sku]! > 0, 'UNKNOWN_LINE')
    requireValue(!m.excluded?.includes(s.code) && arrival(m.now ?? 0, s.leadTimeHours) <= m.deadline, 'UNAVAILABLE')
    requireValue(o.packPriceIdr === line.packPriceIdr && o.packSize === line.packSize &&
      o.version === line.version && o.moqPacks === line.moqPacks && o.stockPacks === line.stockPacks, 'STALE_OFFER')
    integer(line.packs, o.moqPacks, o.stockPacks)
    requireValue(line.packs === o.moqPacks || (line.packs - 1) * o.packSize < q[sku]!, 'PACK_CAP')
    const value = line.packs * o.packPriceIdr
    requireValue(value === line.costIdr)
    units[sku] = (units[sku] ?? 0) + line.packs * o.packSize
    if (!goods[s.code]) shipping += s.shippingFeeIdr
    goods[s.code] = (goods[s.code] ?? 0) + value
    total += value
  }
  requireValue(Object.keys(goods).length === Object.keys(plan.itemsBySupplierIdr).length)
  for (const [code, value] of Object.entries(goods)) {
    requireValue(value >= suppliers.get(code)!.minOrderIdr && plan.itemsBySupplierIdr[code] === value, 'SUBTOTAL')
  }
  requireValue(shipping === plan.shippingIdr && integer(total + shipping) === plan.totalIdr, 'TOTAL')
  requireValue(plan.totalIdr <= integer(limit), 'OVER_BUDGET')
  const surplus: Counts = Object.create(null), extraStock: string[] = []
  for (const [sku, need] of Object.entries(q)) {
    surplus[sku] = (units[sku] ?? 0) - need
    requireValue(surplus[sku]! >= 0, 'UNCOVERED')
  }
  for (const l of plan.lines) {
    const remove = l.packs === l.moqPacks ? l.packs : 1
    if (surplus[l.ingredient]! >= remove * l.packSize) {
      const remaining = goods[l.supplier]! - remove * l.packPriceIdr
      if (remaining > 0 && remaining < suppliers.get(l.supplier)!.minOrderIdr) extraStock.push(l.ingredient)
    }
  }
  return { surplus, extraStock, risks: extraStock.length ? ['EXTRA_STOCK'] : [] }
}
