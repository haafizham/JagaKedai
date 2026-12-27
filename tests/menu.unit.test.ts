import { expect, test } from 'vitest'
import seed from '../fixtures/scenario.json'
import event from '../fixtures/recovery.json'
import { updatePrices, requirements, funds } from '@/lib/domain/supply'
import { solve, shortages, reducePortions } from '@/lib/domain/procurement'
import { allocate, valuation } from '@/lib/domain/valuation'
import { listings, charges, fixes, priceAllowed, preview, ratings } from '@/lib/domain/menu'
import { project } from '@/lib/domain/cycle'

const market = { ...seed, deadline: 13, catalog: updatePrices(seed.catalog, seed.priceDocument, 2) }
const targets = seed.targetPortions
const q = shortages(requirements(seed, targets))
const main = solve(market, q).plan!
const revised = solve({ ...market, excluded: ['SUP-UNGGAS'] }, q).plan!
const listing = seed.listings[0]!


test('Acara gabungan tetap wajib meski pemanggil tidak meneruskan policy', () => {
  const active = { ...seed, version: 'JK3.2', recovery: event }
  const v = valuation(market, main)
  expect(() => requirements(active, { ...targets, GBJ: 79 })).toThrow()
  expect(() => reducePortions(active, market, targets, ratings(active, v), 1500000)).toThrow()
  expect(funds(active, 250).limit).toBe(3400000)
  expect(funds(active, 250, [], 4000000).limit).toBe(3400000)
  expect(project(active, targets, v, 0).contractIdr).toBe(1840000)
  expect(() => project(active, targets, v, 0, { ...event.policy, commitments: [] })).toThrow()
})
test('B11 promo, komisi dan pajak satu kali', () => {
  expect(charges(listing)).toMatchObject({ netIdr: 18178, promoIdr: 4350, commissionIdr: 4930, feeTaxIdr: 542 })
  expect(charges({ ...listing, commissionBase: 'GROSS' }).commissionIdr).toBe(5800)
  expect(() => charges({ ...listing, feeTaxMode: 'INCLUDED' })).toThrow()
  expect(charges(seed.listings[2]!).feeTaxIdr).toBe(0)
})
test('B11 ongkir seri menurut ASCII dan harga PO tetap melekat', () => {
  const lines = ['B', 'A'].map(ingredient => ({ ...seed.catalog[0]!, packPriceIdr: 1, ingredient, packs: 1 }))
  expect(allocate(lines, 1).map(l => l.freight)).toEqual([0, 1])
  const v = valuation(market, main)
  expect(v.landed.find(l => l.ingredient === 'AYM')?.landedIdr).toBe(1623364)
  expect(v.landed.reduce((s, l) => s + l.freight, 0)).toBe(90000)
  expect(v.basis.TLR?.source).toBe('INDICATIVE')
  const old = valuation(market, undefined, [{
    id: 'O', status: 'CONFIRMED', arrivalHour: 13, shippingFeeIdr: 25000,
    lines: [{ ...seed.catalog[0]!, packs: 1 }]
  }])
  expect(old.basis.AYM).toMatchObject({ unitMilli: 55000, source: 'PURCHASE' })
})
test('E23 24 penawaran per basis, katalog awal, baru, utama dan revisi', () => {
  const sets = [valuation({ ...seed, deadline: 13 }), valuation(market), valuation(market, main), valuation(market, revised)]
  const rows = sets.map(v => listings(seed, v))
  expect(rows.map(r => r.length)).toEqual([24, 24, 24, 24])
  expect(rows.map(r => r[0]!.hppIdr)).toEqual([14074, 17009, 17494, 18363])
  expect(rows.map(r => r.filter(l => l.status === 'MERAH').length)).toEqual([0, 4, 4, 6])
  expect(rows[3]![0]).toMatchObject({ marginIdr: -185, marginBps: -102 })
  const missing = valuation({ ...market, excluded: ['SUP-UNGGAS', 'SUP-SERBA'] })
  expect(listings(seed, missing)[0]).toMatchObject({ status: 'NO_BASIS', hppIdr: null })
})
test('B14 net nol, batas kumulatif, promo dan paket gagal tetap di diagnosis', () => {
  const v = valuation(market, revised)
  const zero = { ...listing, fixedFeeIdr: 19178 }
  expect(listings({ ...seed, listings: [zero] }, v)[0]).toMatchObject({ status: 'NET_NON_POSITIVE', marginBps: null })
  expect(priceAllowed(20000, 23000, 1500)).toBe(true)
  expect(priceAllowed(20000, 23001, 1500)).toBe(false)
  const proposals = fixes(seed, v, seed.listings)
  expect(proposals[0]).toMatchObject({ reprice: { priceIdr: 36500, allowed: false }, disablePromo: { marginBps: 1484, allowed: false } })
  expect(proposals[0]!.bundles.find(b => b.with === 'ETJ')?.meetsTarget).toBe(false)
  expect(proposals[0]!.simulations.some(b => b.with === 'ETJ')).toBe(false)
  expect(proposals[2]!.disablePromo).toMatchObject({ allowed: true, marginBps: 2085 })
  const change = { menu: 'GBJ', platform: 'SHOPEEFOOD', action: 'DISABLE_PROMO' as const }
  expect(preview(seed, v, seed.listings, [change])[2]?.merchantPromoBps).toBe(0)
  expect(() => preview(seed, v, seed.listings, [change, change])).toThrow()
  expect(() => preview(seed, v, seed.listings, [{ ...change, action: 'REPRICE', priceIdr: 34000 }])).toThrow()
  expect(seed.listings[2]?.merchantPromoBps).toBe(1500)
})
test('E23 kas, hasil, persediaan dan volume klasik', () => {
  const full = project(seed, targets, valuation(market, main), 10000)
  expect(full).toMatchObject({ cashAfterPOIdr: 3134450, netIdr: 4232860, materialsIdr: 3464743, carryIdr: 983907, resultIdr: 493117, unsold: 0 })
  expect(full.inventory.AYM).toMatchObject({ usedIdr: 1690258, leftIdr: 133106 })
  expect(project(seed, targets, valuation(market, main), 8000)).toMatchObject({ resultIdr: -353455, unsold: 50, materialsIdr: 3464743 })
  expect(project(seed, targets, valuation(market, revised), 10000)).toMatchObject({ resultIdr: 351241, cashAfterPOIdr: 2983450 })
  expect(() => project(seed, targets, valuation(market), 10000)).toThrow()
})
test('B9 E23 heuristik menggunakan margin katalog dan biaya porsi siap', () => {
  const result = reducePortions(seed, market, targets, ratings(seed, valuation(market)), 1500000)
  expect(result.prepared).toBe(160)
  const v = valuation(market, result.plan)
  expect(project(seed, result.portions!, v, 10000)).toMatchObject({ resultIdr: 397413, extraIdr: 80000, netIdr: 2570780 })
})
test('Acara pendapatan kontrak sekali, tanpa menambah kas, tidak mengurangi 80 pesanan', () => {
  const v = valuation(market, main)
  const full = project(seed, targets, v, 10000, event.policy)
  expect(full.netIdr).toBe(4232860 + 80 * (23000 - 18178))
  expect(full.cashAfterPOIdr).toBe(3134450)
  expect(project(seed, targets, v, 0, event.policy).netIdr).toBe(1840000)
  expect(() => project(seed, { ...targets, GBJ: 79 }, v, 10000, event.policy)).toThrow()
})
test('B11 penolakan PO dan pengecualian katalog adalah dua masukan berbeda', () => {
  const catalog = valuation(market, revised)
  const excluded = valuation({ ...market, excluded: ['SUP-UNGGAS'] }, revised)
  expect(catalog.basis.TLR).toEqual({ unitMilli: 2200000, source: 'INDICATIVE' })
  expect(excluded.basis.TLR).toEqual({ unitMilli: 2400000, source: 'INDICATIVE' })
  const cost = (v: typeof catalog) => listings(seed, v).find(r => r.menu === 'TLD')!.hppIdr!
  expect(cost(excluded) - cost(catalog)).toBe(400)
  expect(project(seed, targets, catalog, 10000)).toEqual(project(seed, targets, excluded, 10000))
})
test('B14 harga kedua tetap diuji dari harga pembuka, tanpa solusi atau tarif paket berbeda', () => {
  const v = valuation(market, revised)
  const raised = seed.listings.map((l, i) => i === 0 ? { ...l, priceIdr: 32000 } : l)
  const next = fixes({ ...seed, listings: raised }, v, seed.listings)[0]!
  expect(next.reprice).toMatchObject({ priceIdr: 36500, allowed: false })
  const difficult = seed.listings.map((l, i) => i === 0 ? { ...l, fixedFeeIdr: 13000 } : l)
  const options = fixes({ ...seed, listings: difficult }, v, seed.listings)[0]!
  expect(options.reprice).toMatchObject({ priceIdr: 54500, allowed: false, marginBps: 2030 })
  const impossible = difficult.map((l, i) => i === 0 ? { ...l, fixedFeeIdr: 16000 } : l)
  expect(fixes({ ...seed, listings: impossible }, v, seed.listings)[0]!.reason).toBe('NO_FIX_IN_RANGE')
  expect(options.bundles).toEqual([])
})
test('E23 51 tingkat penjualan, unit dan nilai persediaan tetap seimbang', () => {
  const v = valuation(market, main)
  const opening = seed.ingredients.reduce((n, i) => n + i.openingValueIdr, 0)
  for (let sold = 0; sold <= 10000; sold += 200) {
    const c = project(seed, targets, v, sold)
    expect(c.materialsIdr + c.carryIdr).toBe(opening + main.totalIdr)
    expect(c.resultIdr).toBe(c.netIdr - c.materialsIdr - c.extraIdr - c.fixedCycleCostIdr)
    expect(c.cashAfterPOIdr).toBe(seed.store.cashBalanceIdr - main.totalIdr)
    for (const row of Object.values(c.inventory)) {
      expect(row.left + row.used).toBe(row.qty)
      expect(row.leftIdr + row.usedIdr).toBe(row.total)
    }
  }
})
test('B11 PO dibayar tidak mengurangi saldo dua kali, ongkir dan konsumsi stabil', () => {
  const locked = market.suppliers.map(s => ({
    id: s.code, status: 'RECEIVED' as const, arrivalHour: 12,
    shippingFeeIdr: s.shippingFeeIdr, lines: main.lines.filter(l => l.supplier === s.code)
  }))
  const v = valuation(market, undefined, locked)
  const paid = { ...seed, store: { ...seed.store, cashBalanceIdr: seed.store.cashBalanceIdr - main.totalIdr } }
  expect(project(paid, targets, v, 10000)).toEqual(project(seed, targets, valuation(market, main), 10000))
  expect(() => valuation(market, undefined, [...locked, locked[0]!])).toThrow()
})
