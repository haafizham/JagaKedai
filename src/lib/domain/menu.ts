import { bp, integer, requireValue, rhu, unique, type Kitchen, type Menu } from './supply'
import type { Valuation } from './valuation'

export type Listing = {
  menu: string; platform: string; priceIdr: number; commissionBps: number; fixedFeeIdr: number
  taxOnCommissionBps: number; merchantPromoBps: number; commissionBase: string; feeTaxMode: string; active: boolean
}
export type Catalog = Kitchen & { listings: Listing[]; store: { minMarginBps: number; maxPriceIncreaseBps: number } }
const key = (l: Pick<Listing, 'menu' | 'platform'>) => JSON.stringify([l.menu, l.platform])

export function charges(l: Listing) {
  const price = integer(l.priceIdr, 1, 500000)
  requireValue(['GROSS', 'AFTER_MERCHANT_PROMO'].includes(l.commissionBase))
  requireValue(l.feeTaxMode === 'ADD_ON' || (l.feeTaxMode === 'INCLUDED' && l.taxOnCommissionBps === 0))
  const promoIdr = bp(price, integer(l.merchantPromoBps, 0, 10000))
  const commissionIdr = bp(l.commissionBase === 'GROSS' ? price : price - promoIdr, integer(l.commissionBps, 0, 10000))
  const feeTaxIdr = bp(commissionIdr, integer(l.taxOnCommissionBps, 0, 10000))
  const netIdr = price - promoIdr - commissionIdr - feeTaxIdr - integer(l.fixedFeeIdr)
  return { promoIdr, commissionIdr, feeTaxIdr, netIdr }
}
function replacement(k: Kitchen, m: Menu, v: Valuation) {
  let milli = BigInt(0)
  requireValue(Object.keys(m.recipe).length)
  for (const [sku, q] of Object.entries(m.recipe)) {
    const i = k.ingredients.find(row => row.sku === sku)
    requireValue(i && q !== undefined)
    const basis = v.basis[sku]
    if (!basis) return null
    const n = BigInt(basis.unitMilli) * BigInt(integer(q, 1, 10000)) * BigInt(10000 + integer(i.allowanceBps, 0, 10000))
    milli += (n + BigInt(5000)) / BigInt(10000)
  }
  return integer(rhu(milli, BigInt(1000)))
}
function margin(l: Listing, hppIdr: number | null, target: number) {
  const fees = charges(l)
  const marginIdr = hppIdr === null ? null : fees.netIdr - hppIdr
  const marginBps = marginIdr === null || fees.netIdr <= 0 ? null :
    rhu(BigInt(marginIdr) * BigInt(10000), BigInt(fees.netIdr))
  const status = hppIdr === null ? 'NO_BASIS' : marginBps === null ? 'NET_NON_POSITIVE' :
    marginBps < target ? 'MERAH' : marginBps < target + 500 ? 'KUNING' : 'HIJAU'
  return { menu: l.menu, platform: l.platform, ...fees, hppIdr, marginIdr, marginBps, status }
}
export function listings(k: Catalog, v: Valuation) {
  const target = integer(k.store.minMarginBps, 1, 9500)
  const menus = unique(k.menus, m => m.sku)
  unique(k.listings, key)
  return k.listings.filter(l => l.active).map(l => {
    const menu = menus.get(l.menu)
    requireValue(menu)
    return margin(l, replacement(k, menu, v), target)
  })
}
export function ratings(k: Catalog, v: Valuation) {
  const out: Record<string, (number | null)[]> = Object.create(null)
  for (const row of listings(k, v)) (out[row.menu] ??= []).push(row.marginIdr)
  return out
}
export function priceAllowed(original: number, proposed: number, cap: number) {
  return integer(proposed, 1, 500000) * 10000 <= integer(original, 1, 500000) * (10000 + integer(cap, 0, 10000))
}
function compatible(a: Listing, b: Listing) {
  return a.platform === b.platform && a.fixedFeeIdr === b.fixedFeeIdr && a.commissionBase === b.commissionBase &&
    a.commissionBps === b.commissionBps && a.feeTaxMode === b.feeTaxMode && a.taxOnCommissionBps === b.taxOnCommissionBps
}
export function fixes(k: Catalog, v: Valuation, opening: Listing[]) {
  const originals = unique(opening, key), active = unique(k.listings.filter(l => l.active), key)
  const target = k.store.minMarginBps
  const rows = listings(k, v)
  return rows.filter(r => r.status === 'MERAH').map(row => {
    const l = active.get(key(row))!, original = originals.get(key(row))
    requireValue(original, 'NO_BASE_PRICE')
    const base = integer(original.priceIdr, 1, 500000)
    let reprice: { priceIdr: number; marginBps: number; allowed: boolean } | undefined
    for (let p = l.priceIdr - l.priceIdr % 500 + 500; p <= Math.min(base * 2, 500000); p += 500) {
      const trial = margin({ ...l, priceIdr: p }, row.hppIdr, target)
      if (trial.marginBps !== null && trial.marginBps >= target) {
        reprice = { priceIdr: p, marginBps: trial.marginBps, allowed: priceAllowed(base, p, k.store.maxPriceIncreaseBps) }
        break
      }
    }
    const off = margin({ ...l, merchantPromoBps: 0 }, row.hppIdr, target)
    const disablePromo = l.merchantPromoBps ? {
      marginIdr: off.marginIdr, marginBps: off.marginBps,
      allowed: off.marginBps !== null && off.marginBps >= target
    } : undefined
    const isMain = !k.menus.find(m => m.sku === l.menu)!.bundleCandidate
    const bundles = k.menus.filter(m => isMain && m.bundleCandidate).flatMap(side => {
      const sideKey = key({ platform: l.platform, menu: side.sku })
      const other = active.get(sideKey), sideCost = rows.find(r => key(r) === sideKey)?.hppIdr
      if (!other || sideCost == null || !compatible(l, other)) return []
      const priceIdr = 500 * Math.ceil(95 * (l.priceIdr + other.priceIdr) / 50000)
      if (priceIdr > 500000) return []
      const hppIdr = integer(row.hppIdr! + sideCost)
      const trial = margin({ ...l, priceIdr, merchantPromoBps: 0 }, hppIdr, target)
      return [{
        with: other.menu, priceIdr, hppIdr, netIdr: trial.netIdr, marginBps: trial.marginBps,
        meetsTarget: trial.marginBps !== null && trial.marginBps >= target, availability: 'UNVERIFIED'
      }]
    })
    return {
      menu: l.menu, platform: l.platform, reprice, reason: reprice ? undefined : 'NO_FIX_IN_RANGE',
      disablePromo, bundles, simulations: bundles.filter(b => b.meetsTarget), volumeRisk: true
    }
  })
}
type Edit = { menu: string; platform: string } & ({ action: 'DISABLE_PROMO' } | { action: 'REPRICE'; priceIdr: number })
export function preview(k: Catalog, v: Valuation, opening: Listing[], edits: Edit[]) {
  const proposals = unique(fixes(k, v, opening), key)
  const updates = unique(edits, key)
  for (const [id, edit] of updates) {
    const fix = proposals.get(id)
    requireValue(fix && (edit.action === 'DISABLE_PROMO' ? fix.disablePromo?.allowed :
      edit.action === 'REPRICE' && fix.reprice?.allowed && fix.reprice.priceIdr === edit.priceIdr), 'INVALID_EDIT')
  }
  return k.listings.map(l => {
    const edit = updates.get(key(l))
    if (!edit) return { ...l }
    return edit.action === 'REPRICE' ? { ...l, priceIdr: edit.priceIdr } : { ...l, merchantPromoBps: 0 }
  })
}
