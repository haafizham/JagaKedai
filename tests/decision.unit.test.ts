import { expect, test } from 'vitest'
import seed from '../fixtures/scenario.json'
import event from '../fixtures/recovery.json'
import { checkReport, checkReview, checkSignals } from '../contracts/recovery-rules.mjs'
import { accepts } from '@/lib/api/boundary'
import { requirements, updatePrices } from '@/lib/domain/supply'
import { shortages, solve } from '@/lib/domain/procurement'
import { analyze, compareSuppliers, crossover } from '@/lib/domain/decision'
import type { SearchInput } from '@/lib/domain/recovery'

const catalog = updatePrices(seed.catalog, seed.priceDocument, 2)
const basis = { basisRev: 7, setRef: 'set7', sourceRefs: ['catalog2', 'owner7'], lossBps: 0, sales: 'SINGLE_FIXED' }
const classic = { ...seed, catalog, basisRev: 7, ledger: [], initialPortions: 250, excluded: [] }
function input(): SearchInput {
  return structuredClone({ ...classic, version: 'JK3.2', recovery: event, excluded: ['SUP-UNGGAS'] })
}

test('F34 E23 hasil siklus semua porsi, denominator reguler, titik 197 dan 198', () => {
  const { report, rows } = analyze(input(), basis)
  expect(accepts('RecoveryReport', report)).toBe(true)
  expect(checkReport(report)).toBe(true)
  expect(report.options.map(x => [x.total,x.amount,x.fullIdr,x.lowIdr,x.breakEven])).toEqual([
    [235,3385100,688277,194905,192], [242,3401600,714428,179488,198], [250,3516550,737001,181277,205]
  ])
  const b = rows.find(x => x.total === 242)!
  expect(b).toMatchObject({ committed: 80, regular: 162, lowSold: 209, beforeIdr: -11181, atIdr: 2990,
    thresholdMix: { GBJ: 80, GKL: 23, GSI: 22, NKC: 29, PGO: 44 }, lossIdr: 0 })
})

test('F34 kerusakan dibulatkan satu kali, harga net hilang atau nonpositif menghentikan laporan', () => {
  const k = input()
  const r = analyze(k, { ...basis, lossBps: 3333 })
  const b = r.rows.find(x => x.total === 242)!
  const loss = Math.round(b.carryIdr * 3333 / 10000)
  expect(loss).toBeGreaterThan(0)
  expect([b.lossIdr,b.fullIdr,b.lowIdr]).toEqual([loss,714428-loss,179488-loss])
  const listing = k.listings.find(x => x.platform === k.cycleCase.platform && x.menu === 'GKL')!
  listing.active = false
  expect(analyze(k, basis).report).toMatchObject({ status: 'NO_BASIS', options: [] })
  listing.active = true
  listing.fixedFeeIdr += 20784
  expect(analyze(k, basis).report).toMatchObject({ status: 'NO_BASIS', options: [] })
})

test('F34 titik pertama pada komitmen atau tidak pernah tertutup', () => {
  const k = input()
  k.recovery.policy.commitments[0]!.netPerPortionIdr = 100000
  expect(analyze(k, basis).report.options[0]!.breakEven).toBe(80)
  k.recovery.policy.commitments[0]!.netPerPortionIdr = 0
  expect(analyze(k, basis).report.options[0]!.breakEven).toBeNull()
})

test('G37 G38 perubahan izin, kas dan risiko penjualan terhadap basis yang sama', () => {
  const result = analyze(input(), basis)
  const { report, increment, cash } = result
  expect(report.status).toBe('READY')
  expect(checkSignals(report)).toBe(true)
  expect(increment).toMatchObject({ gap: 7, netIdr: 20784, fullDeltaIdr: 26151,
    spendingIdr: 16500, unusedIdr: 14900, raiseIdr: 1600, costDeltaIdr: 119337, minimumToBeat: 6,
    curve: [-119337,-98553,-77769,-56985,-36201,-15417,5367,26151] })
  expect(cash).toMatchObject({ lowerTotal: 234, lowerAmount: 3314700, releasedIdr: 70400, fullLostIdr: 1751 })
  expect(cash).not.toHaveProperty('optionRef')
  const a = result.rows.find(x => x.total === 235)!, lower = result.rows.find(x => x.total === 234)!
  expect(cash!.carryDeltaIdr).toBe(lower.carryIdr - a.carryIdr)
  const k = input()
  k.excluded.push('SUP-TANI')
  k.basisRev++
  const next = analyze(k, { ...basis, basisRev: k.basisRev })
  expect(next.report.options[0]).toMatchObject({ total: 234, amount: 3396800 })
  expect(() => checkReview(report, { optionRef: report.options[1]!.optionRef, basisRev: 7,
    acceptLimitForReviewIdr: 3401600 }, k.basisRev)).toThrow('STALE_SELECTION')
  expect(analyze(k, basis).report.status).toBe('NO_BASIS')
})

test('G37 seri tidak unggul, tak pernah unggul, sudah unggul, net nol', () => {
  expect(crossover(2, 100, 200)?.minimumToBeat).toBe(1)
  expect(crossover(2, 100, 0)?.minimumToBeat).toBeNull()
  expect(crossover(2, 100, 201)?.minimumToBeat).toBe(0)
  expect(crossover(2, 0, 10)).toBeNull()
})

test.each([[5000,235,6600],[-2000,242,0]])('G37 sensitivitas ongkir %i', (change, total, add) => {
  const k = input()
  k.suppliers.find(s => s.code === 'SUP-SERBA')!.shippingFeeIdr += change!
  const r = analyze(k, basis)
  expect(r.report.options[0]!.total).toBe(total)
  expect(r.rows.find(x => x.total === 242)!.add).toBe(add)
})

test('E23 strategi pada 250 tetap, duplikasi dan larangan pemasok', () => {
  const all = compareSuppliers(classic, basis)
  expect(all.status).toBe('READY')
  expect(all.rows).toHaveLength(9)
  expect(all.rows[0]).toMatchObject({ amount: 3365550, fullIdr: 493117, lowIdr: -353455 })
  expect(all.bestResult).toMatchObject({ amount: 3429000, fullIdr: 526265 })
  const fewer = compareSuppliers({ ...classic, excluded: ['SUP-UNGGAS'] }, basis)
  expect(fewer.rows[0]).toMatchObject({ amount: 3516550, fullIdr: 351241, lowIdr: -495331 })
  expect(fewer.rows.every(x => !x.suppliers.includes('SUP-UNGGAS'))).toBe(true)
  expect(compareSuppliers(classic, basis, { maxVisits: 2 })).toMatchObject({ status: 'SEARCH_LIMIT', rows: [] })
})

test('F34 prioritas berbeda, pencarian terpotong dan pratinjau tunggal', () => {
  const k = input()
  k.recovery.policy.priority = 'LOWEST_SPEND'
  const low = analyze(k, basis)
  expect(low.report.options[0]!.amount).toBe(Math.min(...low.rows.map(x => x.amount)))
  expect(low.rows.find(x => x.total === low.report.options[0]!.total)!.lostPortions).toBe(250 - low.report.options[0]!.total)
  expect(low.report.signals?.increment).toBeNull()
  k.recovery.policy.priority = 'CYCLE_RESULT'
  const best = analyze(k, basis)
  expect(best.report.options[0]!.fullIdr).toBe(Math.max(...best.rows.filter(x => !x.add).map(x => x.fullIdr)))
  expect(analyze(k, basis, { expired: () => true }).report).toMatchObject({ status: 'SEARCH_LIMIT', options: [] })
  k.recovery.policy.flexibility = []
  const preview = analyze(k, basis).report
  expect(preview.status).toBe('PREVIEW_ONLY')
  expect(preview.options).toHaveLength(1)
  expect(preview.signals).toBeUndefined()
})

test('G37 bauran berbeda dianalisis sendiri, tanpa angka selisih antaropsi', () => {
  const k = input()
  k.recovery.policy.flexibility.push({ menu: 'PGO', minimumRequiredPortions: 59 })
  k.recovery.budgetLimitIdr = 3472000
  const { report, increment } = analyze(k, basis)
  expect(report.options.map(x => [x.portions.GKL, x.portions.PGO])).toEqual([[38,59],[40,60]])
  expect(increment).toBeNull()
  expect(report.signals).toMatchObject({ increment: null, reason: 'OUTSIDE_SCOPE' })
  expect(checkSignals(report)).toBe(true)
})

test('G37 bukti, penjualan satuan dan identitas laporan pada revisi yang sama', () => {
  const k = input()
  for (const patch of [{ sales: 'TIERED' }, { sourceRefs: [] }, { sourceRefs: ['a','a'] }, { setRef: '' }])
    expect(analyze(k, { ...basis, ...patch }).report).toMatchObject({ status: 'NO_BASIS', options: [] })
  const a = analyze(k, basis)
  const b = analyze(k, { ...basis, setRef: 'new', lossBps: 10 })
  expect(a.report.options[0]!.optionRef).not.toBe(b.report.options[0]!.optionRef)
  k.recovery.policy.allowBudgetPreview = false
  expect(a.report.policy.allowBudgetPreview).toBe(true)
  const denied = analyze(k, basis)
  expect(denied.report.options).toHaveLength(1)
  expect(denied.increment).toBeNull()
  expect(denied.rows.every(x => !x.add)).toBe(true)
})

test('G38 seri pelepasan kas menurut hasil lalu SKU, tanpa referensi eksekusi', () => {
  const k = input()
  k.targetPortions = { PGO: 1, GKL: 1 }
  k.initialPortions = 2
  k.recovery.policy.commitments = []
  k.recovery.policy.flexibility.push({ menu: 'PGO', minimumRequiredPortions: 0 })
  k.menus = [{ sku: 'GKL', recipe: { KMS: 1 } }, { sku: 'PGO', recipe: { KMS: 1 } }]
  k.ingredients = [{ sku: 'KMS', stock: 0, openingValueIdr: 0, safetyStock: 0, allowanceBps: 0, unit: 'pcs' }]
  k.catalog = [{ supplier: 'SUP-SERBA', ingredient: 'KMS', moqPacks: 1, stockPacks: 5, packPriceIdr: 101, packSize: 1 }]
  const unit = k.listings.find(x => x.menu === 'GKL' && x.platform === k.cycleCase.platform)!
  const other = { ...unit, menu: 'PGO' }
  k.listings = [unit, other]
  expect(analyze(k, basis).cash).toMatchObject({ menu: 'GKL', releasedIdr: 101 })
  other.fixedFeeIdr++
  expect(analyze(k, basis).cash).toMatchObject({ menu: 'PGO', releasedIdr: 101 })
})

test('F34 E23 stok tersedia tanpa pembelian tetap menjadi kapasitas terukur', () => {
  const k = input()
  for (const i of k.ingredients) i.stock += 1000000
  const r = compareSuppliers(k, basis)
  expect(r.status).toBe('READY')
  expect(r.rows).toHaveLength(1)
  expect(r.rows[0]).toMatchObject({ suppliers: [], amount: 0 })
})

test('G37 501 titik maksimum, 100 variasi dengan penjumlahan langsung', () => {
  expect(crossover(500, 100, 20)!.curve).toHaveLength(501)
  expect(() => crossover(501, 10, 1)).toThrow()
  for (let i = 1; i <= 100; i++) {
    const gap = (i * 11) % 23 + 1, net = 41 * i, cost = (i % 19) * 1703
    const r = crossover(gap, net, gap * net - cost)!
    let delta = 0 - cost
    const values = [delta]
    for (let j = 0; j < gap; j++) values.push(delta += net)
    expect(r.curve).toEqual(values)
    const first = values.findIndex(x => x > 0)
    expect(r.minimumToBeat).toBe(first < 0 ? null : first)
  }
})

test('F34 G38 nilai akhir dan kas direkonsiliasi saat Kemas terlambat atau dibayar', () => {
  const initial = solve({ ...classic, deadline: 13 }, shortages(requirements(seed, seed.targetPortions))).plan!
  const opening = seed.ingredients.reduce((n, i) => n + i.openingValueIdr, 0)
  for (const arrivalHour of [13,14]) for (const paid of [true,false]) {
    const k = input()
    k.targetPortions.GKL = 32
    k.recovery.policy.flexibility = []
    k.ledger = [{ id: 'locked', rev: 1, lines: initial.lines.filter(l => l.supplier === 'SUP-KEMAS'),
      status: 'CONFIRMED', arrivalHour, paid, totalIdr: 280000, shippingFeeIdr: 15000, replaceable: false }]
    if (paid) k.store.cashBalanceIdr -= 280000
    const r = analyze(k, basis)
    const row = r.rows[0]!
    expect(row.lateIdr).toBe(arrivalHour === 14 ? 280000 : 0)
    expect(row.cashAfterPOIdr).toBe(seed.store.cashBalanceIdr - row.amount)
    expect(row.materialsIdr + row.carryIdr).toBe(opening + row.amount)
    expect(row.freeAfter).toBe(row.cashAfterPOIdr - seed.store.minimumReserveIdr - 275000)
    if (arrivalHour === 13) expect(row.fullIdr).toBe(714428)
  }
})

test('F34 E23 satu target jangan menembus batas untuk strategi teratas', () => {
  const k = input()
  k.excluded = []
  const allowed = compareSuppliers(k, basis)
  expect(allowed.bestResult!.add).toBe(0)
  expect(allowed.rows.some(x => x.add > 0)).toBe(true)
  k.recovery.policy.allowBudgetPreview = false
  const strict = compareSuppliers(k, basis)
  expect(strict.rows).toEqual(allowed.rows.filter(x => !x.add))
  expect(strict.rows.every(x => x.total === 250 && x.regular === 170)).toBe(true)
  for (const row of strict.rows) expect(row.plan?.totalIdr).toBe(row.amount)
})
