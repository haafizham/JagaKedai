import { expect, test } from 'vitest'
import seed from '../fixtures/scenario.json'
import event from '../fixtures/recovery.json'
import { requirements, updatePrices } from '@/lib/domain/supply'
import { solve, compare, work, reducePortions } from '@/lib/domain/procurement'
import { checkPlan } from '@/lib/domain/check-plan'

const market = { suppliers: seed.suppliers, catalog: updatePrices(seed.catalog, seed.priceDocument, 2), deadline: 13 }
const q = Object.fromEntries(Object.entries(requirements(seed, seed.targetPortions).rows).map(([k, r]) => [k, r.short]))
const supplier = (code: string, order: number, minOrderIdr = 0, shippingFeeIdr = 0) => ({ code, order, minOrderIdr, shippingFeeIdr, leadTimeHours: 1 })
const offer = (supplier: string, ingredient: string, packPriceIdr: number, stockPacks = 3, moqPacks = 1, packSize = 1) =>
  ({ supplier, ingredient, packPriceIdr, stockPacks, moqPacks, packSize })
test('B9 E23 keranjang 250 porsi dan ongkir sekali, input dibalik', () => {
  const plan = solve(market, q).plan!
  expect(plan?.totalIdr).toBe(3365550)
  expect(plan.shippingIdr).toBe(90000)
  expect(plan.itemsBySupplierIdr).toEqual({ 'SUP-UNGGAS': 1712000, 'SUP-TANI': 1183000, 'SUP-KEMAS': 265000, 'SUP-SERBA': 115550 })
  expect(solve({ ...market, catalog: market.catalog.toReversed(), suppliers: market.suppliers.toReversed() }, q).plan).toEqual(plan)
  expect(checkPlan(market, q, plan, 4225000).surplus.AYM).toBe(117)
})
test('B10 waktu, penolakan, kapasitas, harga dan batas pencarian', () => {
  const exclude = (s: string) => ({ ...market, excluded: [s] })
  expect(solve(exclude('SUP-UNGGAS'), q).plan?.totalIdr).toBe(3516550)
  expect(solve({ ...market, now: 6 }, q).plan?.lines.some(l => l.supplier === 'SUP-TANI')).toBe(false)
  const late = { ...market, suppliers: market.suppliers.map(s => s.order === 1 ? { ...s, leadTimeHours: 14 } : s) }
  expect(solve(late, q).plan?.totalIdr).toBe(3450650)
  const cap = market.catalog.map(o => o.ingredient === 'CBR' && o.supplier === 'SUP-TANI' ? { ...o, stockPacks: 3 } : o)
  expect(solve({ ...market, catalog: cap }, q).plan?.totalIdr).toBe(3389850)
  const prices = market.catalog.map((o, i) => i ? o : { ...o, packPriceIdr: 360000 })
  expect(solve({ ...market, catalog: prices }, q).plan?.totalIdr).toBe(3516550)
  expect(solve(market, q, work(1))).toEqual({ status: 'SEARCH_LIMIT' })
  expect(solve(market, q, work(100, () => true)).plan).toBeUndefined()
  expect(solve(market, { AYM: 0 })).toEqual({ status: 'NO_PURCHASE' })
  expect(solve(market, { AYM: 200000 })).toMatchObject({ status: 'INFEASIBLE_IN_SCOPE', deficits: { AYM: 40000 } })
  expect(solve({ ...market, suppliers: [...market.suppliers, supplier('X', 4)] }, q).status).toBe('UNSUPPORTED_SCOPE')
})
test('B13 audit independen baris dan batas kas', () => {
  const plan = solve(market, q).plan!
  const first = plan.lines[0]!
  for (const lines of [plan.lines.slice(1), [...plan.lines, first], ...[0, 101, 4].map(packs => [{ ...first, packs }, ...plan.lines.slice(1)])])
    expect(() => checkPlan(market, q, { ...plan, lines }, 4225000)).toThrow()
  expect(() => checkPlan(market, q, { ...plan, shippingIdr: 0 }, 4225000)).toThrow()
  expect(() => checkPlan(market, q, plan, 3365549)).toThrow()
  expect(() => checkPlan({ ...market, deadline: 5 }, q, plan, 4225000)).toThrow()
  expect(() => checkPlan({ ...market, catalog: seed.catalog }, q, plan, 4225000)).toThrow()
})
test('B15 dana kedua opsi diperiksa pada basis identik', () => {
  expect(compare(market, q, 4225000)).toMatchObject({ single: { totalIdr: 3613650 }, differenceIdr: 248100 })
  expect(compare(market, q, 3400000)).toMatchObject({ reason: 'OVER_BUDGET', differenceIdr: null })
  expect(compare({ ...market, excluded: ['SUP-SERBA'] }, q, 4225000)).toMatchObject({ reason: 'NO_SINGLE', differenceIdr: null })
  expect(compare(market, q, 4225000, work(1))).toMatchObject({ reason: 'SEARCH_LIMIT', differenceIdr: null })
})
test('B9 blok terakhir 2, stok cukup, nol dana, perlindungan Acara', () => {
  const ratings = { GBJ: [100, 20], GKL: [-1] }
  const run = (n: number) => reducePortions(seed, market, { GBJ: n, GKL: 3 }, ratings, 0)
  expect(run(7)).toMatchObject({ portions: { GBJ: 7, GKL: 0 }, lost: 3, removed: ['GKL'], plan: undefined })
  expect(() => reducePortions(seed, market, seed.targetPortions, ratings, 0, { policy: event.policy })).toThrow()
})
test('B13 MOQ, minimum subtotal, ekstra dan seri', () => {
  const m = {
    suppliers: [supplier('A', 0, 12), supplier('B', 1)], deadline: 1,
    catalog: [offer('A', 'X', 3, 2, 2), offer('B', 'X', 2), offer('A', 'Y', 6)]
  }
  const plan = solve(m, { X: 1, Y: 1 }).plan!
  expect(plan.totalIdr).toBe(12)
  expect(solve(m, { X: 1 }).plan?.totalIdr).toBe(2)
  expect(solve(m, { Y: 1 }).status).toBe('INFEASIBLE_IN_SCOPE')
  const extra = { ...m, suppliers: [supplier('A', 0, 9), supplier('B', 1)], catalog: [offer('A', 'X', 3), offer('B', 'X', 2, 2, 2, 2), offer('A', 'Y', 6)] }
  const basket = solve(extra, { X: 4, Y: 1 }).plan!
  expect(checkPlan(extra, { X: 4, Y: 1 }, basket, 100).extraStock).toContain('X')
  const tie = { ...m, suppliers: [supplier('A', 0), supplier('B', 1)], catalog: [offer('B', 'X', 3), offer('A', 'X', 3)] }
  expect(solve(tie, { X: 1 }).plan?.lines[0]?.supplier).toBe('A')
})
test('B9 batas kumulatif tanpa hasil parsial', () => {
  const target = { GBJ: 71, GKL: 3 }
  const ratings = { GBJ: [100, 20], GKL: [null] }
  const result = reducePortions(seed, market, target, ratings, 0)
  expect(result.risks).toEqual(['REDUCED_PORTIONS', 'NO_SAFETY'])
  expect(result.prepared).toBeLessThan(71)
  expect(reducePortions(seed, market, target, ratings, 100000, {}, work(1))).toEqual({ status: 'SEARCH_LIMIT' })
  expect(reducePortions(seed, market, target, { GBJ: [-1] }, 0).status).toBe('NO_PORTIONS')
})
test('B13 audit menolak MOQ yang kurang meski nilai dan cakupan sesuai', () => {
  const m = { suppliers: [supplier('A', 0)], catalog: [offer('A', 'X', 3, 3, 2)], deadline: 1 }
  const fake = { lines: [{ ...m.catalog[0]!, packs: 1, costIdr: 3 }], totalIdr: 3, shippingIdr: 0, itemsBySupplierIdr: { A: 3 } }
  expect(() => checkPlan(m, { X: 1 }, fake, 3)).toThrow()
  expect(solve(m, { X: 1 }).plan?.totalIdr).toBe(6)
})

test.each([
  [0, false], [3428999, false], [3429000, true], [3429001, true], [4225000, true]
] as const)('B15 tanpa Serba, dana utama diperiksa pada batas Rp%i', (limit, affordable) => {
  const m = { ...market, excluded: ['SUP-SERBA'] }
  const result = compare(m, q, limit)
  expect(result).toMatchObject({
    primary: { status: 'OK', plan: { totalIdr: 3429000 } },
    primaryAffordable: affordable, singleAvailable: false, singleAffordable: null,
    reason: affordable ? 'NO_SINGLE' : 'OVER_BUDGET', differenceIdr: null
  })
  expect(result.single).toBeUndefined()
  const audit = () => checkPlan(m, q, result.primary!.plan!, limit)
  if (affordable) expect(audit).not.toThrow()
  else expect(audit).toThrow('OVER_BUDGET')
})

test.each([
  [3365549, false, false], [3365550, true, false], [3613649, true, false],
  [3613650, true, true], [4225000, true, true]
] as const)('B15 dana utama dan pembanding dipisahkan pada batas Rp%i', (limit, primary, single) => {
  const result = compare(market, q, limit)
  expect(result).toMatchObject({
    primaryAffordable: primary, singleAvailable: true, singleAffordable: single,
    reason: primary && single ? 'OK' : 'OVER_BUDGET',
    differenceIdr: primary && single ? 248100 : null
  })
  for (const [plan, affordable] of [[result.primary!.plan!, primary], [result.single!, single]] as const) {
    const audit = () => checkPlan(market, q, plan, limit)
    if (affordable) expect(audit).not.toThrow()
    else expect(audit).toThrow('OVER_BUDGET')
  }
})

test('B15 tanpa rencana atau pencarian terpotong tidak menciptakan pembanding', () => {
  for (const [result, reason] of [
    [compare(market, { AYM: 0 }, 0), 'NO_PURCHASE'],
    [compare(market, { AYM: 200000 }, 4225000), 'INFEASIBLE_IN_SCOPE'],
    [compare(market, q, 4225000, work(1)), 'SEARCH_LIMIT']
  ] as const) {
    expect(result).toMatchObject({
      reason, primaryAffordable: null, singleAvailable: null, singleAffordable: null, differenceIdr: null
    })
    expect(result.primary).toBeUndefined()
    expect(result.single).toBeUndefined()
  }
})

test('B15 anggaran pencarian habis sesudah rencana utama, tanpa selisih parsial', () => {
  const meter = work()
  const start = meter.remaining
  expect(solve(market, q, meter).status).toBe('OK')
  const result = compare(market, q, 0, work(start - meter.remaining))
  expect(result).toMatchObject({
    reason: 'SEARCH_LIMIT', primaryAffordable: false,
    singleAvailable: null, singleAffordable: null, differenceIdr: null
  })
  expect(result.primary).toBeUndefined()
  expect(result.single).toBeUndefined()
})
