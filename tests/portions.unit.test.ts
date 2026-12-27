import seed from '../fixtures/scenario.json'
import { updatePrices } from '@/lib/domain/supply'
import { reducePortions, solve, shortages } from '@/lib/domain/procurement'
import { requirements } from '@/lib/domain/supply'
import { expect, test } from 'vitest'

test('B9 pembanding heuristik tanpa pengaman Rp1,5 juta pada harga baru', () => {
  const market = { suppliers: seed.suppliers, catalog: updatePrices(seed.catalog, seed.priceDocument, 2), deadline: 13 }
  // Independent small-number calculation for this synthetic input, all rates after promo.
  const margins: Record<string, number[]> = {}
  for (const m of seed.menus) {
    const cost = Object.entries(m.recipe).reduce((sum, [sku, qty]) => {
      const prices = market.catalog.filter(o => o.ingredient === sku).map(o => o.packPriceIdr / o.packSize)
      const allowance = seed.ingredients.find(i => i.sku === sku)!.allowanceBps
      return sum + Math.round(Math.min(...prices) * 1000 * qty! * (10000 + allowance) / 10000)
    }, 0)
    margins[m.sku] = seed.listings.filter(l => l.menu === m.sku && l.active).map(l => {
      const sale = l.priceIdr - Math.round(l.priceIdr * l.merchantPromoBps / 10000)
      const fee = Math.round(sale * l.commissionBps / 10000)
      return sale - fee - Math.round(fee * l.taxOnCommissionBps / 10000) - l.fixedFeeIdr - Math.round(cost / 1000)
    })
  }
  const reduced = reducePortions(seed, market, seed.targetPortions, margins, 1500000)
  expect(reduced.portions).toEqual({ GBJ: 0, GKL: 30, NKC: 40, PGO: 60, GSI: 30 })
  expect(reduced.plan?.totalIdr).toBe(1458050)
  expect(reduced.lost).toBe(90)
  const same = shortages(requirements(seed, reduced.portions!, { safety: false }))
  expect(solve(market, same).plan).toEqual(reduced.plan)
})
