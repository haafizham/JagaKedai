export type Counts = Record<string, number>
export type Ingredient = { sku: string; unit: string; stock: number; safetyStock: number; allowanceBps: number; openingValueIdr: number }
export type Menu = { sku: string; recipe: Partial<Counts>; bundleCandidate?: boolean }
type Profile = { version?: string; targetPortions?: Counts; recovery?: { policy: Policy; budgetLimitIdr: number } }
export type Kitchen = Profile & { ingredients: Ingredient[]; menus: Menu[]; store: { productionLeadHours: number } }
export type Offer = {
  supplier: string; ingredient: string; packSize: number; packPriceIdr: number
  moqPacks: number; stockPacks: number; version?: number
}
export type Order = {
  paid?: boolean
  id: string; status: 'APPROVED' | 'SENT' | 'CONFIRMED' | 'RECEIVED'; arrivalHour: number
  shippingFeeIdr: number; lines: (Offer & { packs: number })[]
}
export type Policy = {
  flexibility?: { menu: string; minimumRequiredPortions: number }[]
  prepHours: number; commitments: {
    ref: string; menu: string; committedPortions: number; fulfillmentDeadlineHours: number
    commitmentStatus: string; netPerPortionIdr: number
  }[]
}
export type Context = { safety?: boolean; policy?: Policy; orders?: Order[]; unusable?: Counts }

export function requireValue(condition: unknown, message = 'INVALID_INPUT'): asserts condition {
  if (!condition) throw new RangeError(message)
}
export function integer(n: number, min = 0, max = 1_000_000_000) {
  requireValue(Number.isSafeInteger(n) && n >= min && n <= max)
  return n
}
export function rhu(n: bigint, d: bigint) {
  requireValue(d > BigInt(0))
  const magnitude = ((n < BigInt(0) ? -n : n) * BigInt(2) + d) / (BigInt(2) * d)
  return integer(Number(n < BigInt(0) ? -magnitude : magnitude), Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)
}
export function bp(value: number, bps: number) {
  requireValue(Number.isSafeInteger(value))
  return rhu(BigInt(value) * BigInt(integer(bps, 0, 20000)), BigInt(10000))
}
export function convert(quantity: number, from: string, to: string) {
  requireValue(['g', 'ml', 'pcs'].includes(to))
  if (from === to) return integer(quantity)
  requireValue((from === 'kg' && to === 'g') || (from === 'l' && to === 'ml'))
  requireValue(Number.isFinite(quantity))
  return integer(quantity * 1000)
}
export function arrival(now: number, remainingHours: number) {
  return integer(now) + integer(remainingHours, 0, 168)
}
export function unique<T>(items: T[], key: (item: T) => string) {
  const map = new Map<string, T>()
  for (const item of items) {
    const id = key(item)
    requireValue(typeof id === 'string' && id.length > 0 && !map.has(id), 'DUPLICATE_OR_MISSING')
    map.set(id, item)
  }
  return map
}
export const offerId = (o: Pick<Offer, 'supplier' | 'ingredient'>) => JSON.stringify([o.supplier, o.ingredient])
export function validateOffer(o: Offer) {
  requireValue(o.supplier && o.ingredient)
  integer(o.packSize, 1, 10000000)
  integer(o.packPriceIdr, 1, 10000000)
  integer(o.stockPacks, 0, 100)
  integer(o.moqPacks, 1, 100)
  if (o.version !== undefined) integer(o.version, 1)
}
type Change = Pick<Offer, 'supplier' | 'ingredient' | 'packSize'> & { oldPackPriceIdr: number; newPackPriceIdr: number }
// Called on already reviewed rows. Persist the source and actor at the application boundary.
export function updatePrices(catalog: Offer[], changes: Change[], version: number) {
  const rows = unique(catalog, offerId)
  const updates = unique(changes, offerId)
  requireValue(updates.size > 0)
  for (const [key, c] of updates) {
    const old = rows.get(key)
    requireValue(old && old.packSize === c.packSize && old.packPriceIdr === c.oldPackPriceIdr &&
      integer(version, 1) > (old.version ?? 1), 'STALE_PRICE')
    rows.set(key, { ...old, packPriceIdr: c.newPackPriceIdr, version })
  }
  return available([...rows.values()])
}

// Only retained orders enter this snapshot. Stocks and supplier capacities start before these orders.
function retained(orders: Order[]) {
  unique(orders, o => o.id)
  for (const o of orders) {
    requireValue(['APPROVED', 'SENT', 'CONFIRMED', 'RECEIVED'].includes(o.status) && o.lines.length)
    integer(o.arrivalHour)
    integer(o.shippingFeeIdr)
    unique(o.lines, l => l.ingredient)
    for (const l of o.lines) {
      validateOffer(l)
      requireValue(l.supplier === o.lines[0]!.supplier)
      integer(l.packs, l.moqPacks, l.stockPacks)
    }
  }
  return orders
}
export function available(catalog: Offer[], orders: Order[] = []) {
  const rows = unique(catalog.map(o => ({ ...o })), offerId)
  catalog.forEach(validateOffer)
  for (const order of retained(orders)) for (const line of order.lines) {
    const row = rows.get(offerId(line))
    if (row) {
      requireValue(row.packSize === line.packSize, 'PACK_CHANGED')
      row.stockPacks = Math.max(0, row.stockPacks - line.packs)
    }
  }
  return [...rows.values()]
}
export function portions(target: Counts) {
  return integer(Object.values(target).reduce((n, q) => n + integer(q, 0, 500), 0), 1, 500)
}
export function commitments(policy: Policy, target: Counts) {
  unique(policy.commitments, c => c.ref)
  const mandatory: Counts = Object.create(null)
  for (const c of policy.commitments) {
    requireValue(['PREPAID', 'CONFIRMED', 'DEPOSIT'].includes(c.commitmentStatus))
    integer(c.netPerPortionIdr, 0, 10000000)
    const total = (mandatory[c.menu] ?? 0) + integer(c.committedPortions, 1, 500)
    requireValue(Object.hasOwn(target, c.menu) && total <= target[c.menu]!, 'COMMITMENT')
    mandatory[c.menu] = total
  }
  return mandatory
}
export type Requirement = { need: number; safety: number; short: number; stock: number; inbound: number; unit: string }
// A combined event snapshot is authoritative even when an older caller omits its policy.
function policyFor(k: Profile, supplied?: Policy) {
  const active = k.recovery?.policy
  requireValue(k.version !== 'JK3.2' || active || supplied, 'POLICY_REQUIRED')
  if (active && supplied && active !== supplied) {
    const current = unique(active.commitments, c => c.ref)
    const other = unique(supplied.commitments, c => c.ref)
    requireValue(active.prepHours === supplied.prepHours && current.size === other.size, 'POLICY_CONFLICT')
    for (const [ref, a] of current) {
      const b = other.get(ref)
      requireValue(b && a.menu === b.menu && a.committedPortions === b.committedPortions &&
        a.netPerPortionIdr === b.netPerPortionIdr && a.commitmentStatus === b.commitmentStatus &&
        a.fulfillmentDeadlineHours === b.fulfillmentDeadlineHours, 'POLICY_CONFLICT')
    }
  }
  return active ?? supplied
}

export function requirements(k: Kitchen, target: Counts, ctx: Context = {}) {
  const prepared = portions(target)
  const ingredients = unique(k.ingredients, i => i.sku)
  const menus = unique(k.menus, m => m.sku)
  for (const key of Object.keys(target)) requireValue(menus.has(key))
  let deadline = integer(k.store.productionLeadHours, 1, 72)
  const policy = policyFor(k, ctx.policy)
  if (policy) {
    requireValue(ctx.safety !== false, 'SAFETY_REQUIRED')
    commitments(policy, target)
    if (policy.flexibility && k.targetPortions) {
      const flexible = unique(policy.flexibility, f => f.menu)
      for (const key of flexible.keys()) requireValue(Object.hasOwn(k.targetPortions, key))
      for (const key of new Set([...Object.keys(k.targetPortions), ...Object.keys(target)])) {
        const max = k.targetPortions[key] ?? 0
        const min = flexible.get(key)?.minimumRequiredPortions ?? max
        integer(target[key] ?? 0, integer(min, 0, max), max)
      }
    }
    const prep = integer(policy.prepHours, 0, 48)
    for (const c of policy.commitments)
      deadline = Math.min(deadline, integer(c.fulfillmentDeadlineHours, 1, 168) - prep)
    requireValue(deadline >= 0, 'DEADLINE')
  }
  const rows: Record<string, Requirement> = Object.create(null)
  for (const i of k.ingredients) {
    integer(i.allowanceBps, 0, 10000)
    integer(i.safetyStock)
    integer(i.openingValueIdr)
    rows[i.sku] = { unit: i.unit, stock: convert(i.stock, i.unit, i.unit), inbound: 0, need: 0, safety: 0, short: 0 }
  }
  for (const m of menus.values()) {
    requireValue(Object.keys(m.recipe).length)
    for (const [sku, qty] of Object.entries(m.recipe)) {
      const i = ingredients.get(sku)
      requireValue(i && qty !== undefined, 'UNKNOWN_INGREDIENT')
      const numerator = BigInt(target[m.sku] ?? 0) * BigInt(integer(qty, 1, 10000)) * BigInt(10000 + i.allowanceBps)
      rows[sku]!.need += Number((numerator + BigInt(9999)) / BigInt(10000))
    }
  }
  const late: string[] = []
  for (const o of retained(ctx.orders ?? [])) {
    if (o.status === 'CONFIRMED' && o.arrivalHour > deadline) late.push(o.id)
    for (const line of o.lines) {
      const row = rows[line.ingredient]
      requireValue(row)
      const units = line.packSize * line.packs
      if (o.status === 'RECEIVED') row.stock = integer(row.stock + units)
      if (o.status === 'CONFIRMED' && o.arrivalHour <= deadline) row.inbound = integer(row.inbound + units)
    }
  }
  for (const [sku, q] of Object.entries(ctx.unusable ?? {})) {
    const row = rows[sku]
    requireValue(row)
    row.stock -= integer(q, 0, row.stock)
  }
  for (const i of k.ingredients) {
    const row = rows[i.sku]!
    if (row.need && ctx.safety !== false) row.safety = i.safetyStock
    row.short = Math.max(0, row.need + row.safety - row.stock - row.inbound)
  }
  return { rows, deadline, prepared, late, policy }
}
type Budget = Profile & {
  store: { cashBalanceIdr: number; minimumReserveIdr: number };
  cycleCase: { fixedCycleCostIdr: number; extraVariablePerPreparedIdr: number }
}
// Legacy snapshots settle on receipt. Recovery ledger entries always supply payment explicitly.
export function settled(order: Order) {
  return order.paid ?? order.status === 'RECEIVED'
}
export function funds(k: Budget, initialPortions: number, orders: Order[] = [], budgetLimitIdr?: number) {
  const operations = integer(integer(k.cycleCase.fixedCycleCostIdr) +
    integer(k.cycleCase.extraVariablePerPreparedIdr) * integer(initialPortions, 1, 500))
  let paid = 0, held = 0
  for (const o of retained(orders)) {
    const cost = integer(o.lines.reduce((n, l) => n + l.packs * l.packPriceIdr, o.shippingFeeIdr))
    if (settled(o)) paid += cost
    else held += cost
  }
  integer(paid + held)
  const free = integer(k.store.cashBalanceIdr) - integer(k.store.minimumReserveIdr) - operations - held
  const activeLimit = k.recovery ? integer(k.recovery.budgetLimitIdr) : 1_000_000_000
  const ceiling = budgetLimitIdr === undefined ? activeLimit : Math.min(activeLimit, integer(budgetLimitIdr))
  return { operations, paid, held, free, limit: Math.min(free, ceiling - paid - held) }
}
