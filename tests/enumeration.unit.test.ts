import { expect, test } from 'vitest'
import { solve } from '@/lib/domain/procurement'
import type { Market } from '@/lib/domain/check-plan'

// Flat cartesian product over all stock counts. No DP, supplier pruning or production audit.
function exhaustive(m: Market, demand: number[]) {
  const radix = m.catalog.map(o => o.stockPacks + 1)
  let best: number[] | undefined
  const count = radix.reduce((a, b) => a * b, 1)
  for (let code = 0; code < count; code++) {
    let digits = code
    const quantities = radix.map(base => {
      const n = digits % base
      digits = Math.floor(digits / base)
      return n
    })
    const covered = [0, 0], bills = [0, 0], sequence: number[] = []
    let valid = true, lines = 0
    for (const [i, o] of m.catalog.entries()) {
      const n = quantities[i]!, sku = Math.floor(i / 2), supplier = i % 2
      if (n) {
        if (!demand[sku] || n < o.moqPacks || (n > o.moqPacks && (n - 1) * o.packSize >= demand[sku]!) ||
          m.suppliers[supplier]!.leadTimeHours > m.deadline) { valid = false; break }
        bills[supplier]! += n * o.packPriceIdr
        covered[sku]! += n * o.packSize
        sequence.push(supplier, n)
        lines++
      }
      if (supplier) sequence.push(-1)
    }
    if (!valid || demand.some((d, i) => covered[i]! < d)) continue
    const used = [0, 1].filter(i => bills[i])
    if (used.some(i => bills[i]! < m.suppliers[i]!.minOrderIdr)) continue
    const cost = used.reduce((s, i) => s + bills[i]! + m.suppliers[i]!.shippingFeeIdr, 0)
    const score = [cost, used.length, lines, ...used, ...sequence]
    const first = score.findIndex((v, i) => v !== best?.[i])
    if (!best || (first >= 0 && score[first]! < best[first]!)) best = score
  }
  return best
}
test('E23 300 pasar kecil, seluruh kuantitas, urutan seri dan minimum faktur', () => {
  let state = 721
  function draw(base: number) {
    state = state * 16807 % 2147483647
    return state % base
  }
  let solved = 0
  for (let sample = 0; sample < 300; sample++) {
    const suppliers = ['A', 'B'].map((code, order) => ({
      code, order, shippingFeeIdr: draw(5),
      minOrderIdr: draw(9), leadTimeHours: 1 + draw(4)
    }))
    const catalog = ['X', 'Y'].flatMap(ingredient => suppliers.map(s => ({
      ingredient, supplier: s.code,
      packSize: draw(3) + 1, packPriceIdr: draw(5) + 1, moqPacks: draw(2) + 1, stockPacks: draw(4)
    })))
    const market = { suppliers, catalog, deadline: 3 }
    const X = 1 + draw(5), Y = 1 + draw(4)
    const expected = exhaustive(market, [X, Y])
    const result = solve(market, { Y, X })
    if (!expected) {
      expect(result.status).toBe('INFEASIBLE_IN_SCOPE')
      continue
    }
    solved++
    const p = result.plan!
    const used = suppliers.filter(s => p.itemsBySupplierIdr[s.code]).map(s => s.order)
    const sequence = ['X', 'Y'].flatMap(sku => [...p.lines.filter(l => l.ingredient === sku)
      .flatMap(l => [l.supplier === 'A' ? 0 : 1, l.packs]), -1])
    expect([p.totalIdr, used.length, p.lines.length, ...used, ...sequence]).toEqual(expected)
  }
  expect(solved).toBeGreaterThan(20)
  expect(solved).toBeLessThan(280)
})

test('E23 seri terakhir ditentukan oleh pasangan pemasok dan jumlah pak per SKU', () => {
  const suppliers = ['A', 'B'].map((code, order) => ({
    code, order, shippingFeeIdr: 0, minOrderIdr: 0, leadTimeHours: 1
  }))
  const catalog = ['X', 'Y'].flatMap(ingredient => suppliers.map(({ code }) => ({
    ingredient, supplier: code, packSize: 1, packPriceIdr: 10, moqPacks: 1, stockPacks: 2
  })))
  const market = { suppliers, catalog, deadline: 13 }
  // Both 1+2 and 2+1 cover three units at the same cost with the same suppliers and line count.
  const split = solve(market, { X: 3 }).plan!
  expect(split.totalIdr).toBe(30)
  expect(split.lines.map(l => [l.supplier, l.packs])).toEqual([['A', 1], ['B', 2]])

  // Four tied baskets. For two baskets even the complete first SKU is identical.
  const best = exhaustive(market, [3, 3])
  expect(best).toEqual([60, 2, 4, 0, 1, 0, 1, 1, 2, -1, 0, 1, 1, 2, -1])
  const first = solve(market, { X: 3, Y: 3 })
  expect(first.status).toBe('OK')
  expect(first.plan!.totalIdr).toBe(60)
  expect(first.plan!.lines.map(l => [l.ingredient, l.supplier, l.packs])).toEqual([
    ['X', 'A', 1], ['X', 'B', 2], ['Y', 'A', 1], ['Y', 'B', 2]
  ])
  for (const offers of [catalog, catalog.toReversed()]) {
    for (const sellers of [suppliers, suppliers.toReversed()]) {
      const input = { ...market, suppliers: sellers, catalog: offers }
      expect(solve(input, { Y: 3, X: 3 })).toEqual(first)
      expect(solve(input, { X: 3, Y: 3 })).toEqual(first)
    }
  }
})
