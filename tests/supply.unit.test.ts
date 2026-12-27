import { expect, test } from 'vitest'
import seed from '../fixtures/scenario.json'
import event from '../fixtures/recovery.json'
import { bp, rhu, convert, requirements, funds, updatePrices, available, arrival, type Order } from '@/lib/domain/supply'

test('B8 pembulatan setengah menjauhi nol dan perkalian eksak', () => {
  expect(rhu(BigInt(-5), BigInt(2))).toBe(-3)
  expect(rhu(BigInt(5), BigInt(2))).toBe(3)
  expect(bp(-15, 1000)).toBe(-2)
  expect(bp(9007199254740991, 9999)).toBe(9006298534815517)
  expect(() => rhu(BigInt(1), BigInt(0))).toThrow()
  expect(() => rhu(BigInt(Number.MAX_SAFE_INTEGER) + BigInt(1), BigInt(1))).toThrow()
})
test('B10 satuan tidak boleh lintas dimensi', () => {
  expect(convert(5, 'kg', 'g')).toBe(5000)
  expect(convert(1, 'l', 'ml')).toBe(1000)
  expect(convert(3, 'pcs', 'pcs')).toBe(3)
  expect(() => convert(1, 'ml', 'g')).toThrow()
  expect(() => convert(-1, 'kg', 'g')).toThrow()
})
const targets = seed.targetPortions
const order: Order = {
  id: 'o1', status: 'CONFIRMED', arrivalHour: 13, shippingFeeIdr: 25000,
  lines: [{ ...seed.catalog[0]!, packs: 1 }]
}
test('B10 kebutuhan resep, pengaman hanya saat dipakai dan stok layak', () => {
  const d = requirements(seed, targets)
  expect(d.rows.AYM).toMatchObject({ need: 26883, safety: 2000, short: 24883 })
  expect(d.rows.TLR?.safety).toBe(0)
  expect(requirements(seed, targets, { safety: false }).rows.AYM?.short).toBe(22883)
  expect(requirements(seed, targets, { unusable: { AYM: 4000 } }).rows.AYM?.short).toBe(28883)
  expect(requirements(seed, { GBJ: 1 }).rows.AYM?.short).toBe(0)
  expect(requirements(seed, { GBJ: 1, GSI: 1 }).rows.AYM?.need).toBe(155 + 114)
})
test('B10 tenggat inklusif, DELAY dari sekarang, penerimaan sekali dari stok awal', () => {
  expect(arrival(4, 10)).toBe(14)
  for (const arrivalHour of [12, 13, 14]) {
    const d = requirements(seed, targets, { orders: [{ ...order, arrivalHour }] })
    expect(d.rows.AYM?.inbound).toBe(arrivalHour <= 13 ? 5000 : 0)
    expect(d.late).toEqual(arrivalHour === 14 ? ['o1'] : [])
  }
  for (const status of ['SENT', 'APPROVED', 'RECEIVED'] as const) {
    const row = requirements(seed, targets, { orders: [{ ...order, status }] }).rows.AYM!
    expect(row.inbound).toBe(0)
    expect(row.stock).toBe(status === 'RECEIVED' ? 9000 : 4000)
  }
  expect(() => requirements(seed, targets, { orders: [order, order] })).toThrow()
})
test('B8 kas kasir, dana operasi awal dan batas siklus setelah penerimaan', () => {
  expect(funds(seed, 250)).toMatchObject({ operations: 275000, limit: 4225000 })
  expect(funds(seed, 250, [], 0).limit).toBe(0)
  const held = funds(seed, 250, [order], 3400000)
  expect(held).toMatchObject({ held: 275000, free: 3950000, limit: 3125000 })
  const paid = funds({ ...seed, store: { ...seed.store, cashBalanceIdr: 6225000 } }, 250, [{ ...order, status: 'RECEIVED' }], 3400000)
  expect(paid).toEqual({ ...held, held: 0, paid: 275000 })
  expect(funds(seed, 250, [order], 200000).limit).toBe(-75000)
})
test('B11 harga terkonfirmasi tidak mengubah katalog awal atau PO terikat', () => {
  const catalog = updatePrices(seed.catalog, seed.priceDocument, 2)
  expect(catalog.filter(c => c.version === 2)).toHaveLength(4)
  expect(catalog[0]?.packPriceIdr).toBe(320000)
  expect(order.lines[0]?.packPriceIdr).toBe(250000)
  expect(() => updatePrices(catalog, seed.priceDocument, 3)).toThrow()
  expect(() => updatePrices(seed.catalog, [...seed.priceDocument, ...seed.priceDocument], 2)).toThrow()
  expect(available(catalog, [order])[0]?.stockPacks).toBe(19)
})
test('Acara menjaga pesanan wajib, pengaman dan batas persiapan', () => {
  const policy = event.policy
  expect(requirements(seed, targets, { policy }).deadline).toBe(13)
  expect(requirements(seed, targets, { policy: { ...policy, prepHours: 3 } }).deadline).toBe(12)
  expect(() => requirements(seed, { ...targets, GBJ: 79 }, { policy })).toThrow()
  expect(() => requirements(seed, targets, { policy, safety: false })).toThrow()
})
test('masukan tidak lengkap, di luar rentang, atau resep asing ditolak', () => {
  for (const n of [0, 501, 1.1, -1, NaN]) expect(() => requirements(seed, { GBJ: n })).toThrow()
  expect(() => requirements(seed, { unknown: 1 })).toThrow()
  expect(() => requirements({ ...seed, menus: [{ sku: 'X', recipe: { unknown: 1 } }] }, { X: 1 })).toThrow()
  expect(() => requirements({ ...seed, menus: [{ sku: 'X', recipe: { AYM: 0 } }] }, { X: 1 })).toThrow()
  expect(() => available([{ ...seed.catalog[0]!, packPriceIdr: 0 }])).toThrow()
  expect(() => available([{ ...seed.catalog[0]!, moqPacks: 0 }])).toThrow()
})
test('B8 B10 variasi stok, resep dan urutan tidak mengubah kekekalan unit', () => {
  for (let n = 1; n <= 50; n++) {
    const stock = n % 3 === 0 ? 0 : n * 100
    const k = {
      ...seed, ingredients: [{ ...seed.ingredients[0]!, stock, allowanceBps: 777, safetyStock: 4 }],
      menus: [{ sku: 'R', recipe: { AYM: n } }, { sku: 'S', recipe: { AYM: 1 } }]
    }
    const row = requirements(k, { R: n, S: 1 }).rows.AYM!
    const expected = Math.ceil(n * n * 10777 / 10000) + 2
    expect(row.need).toBe(expected)
    expect(row.short + stock).toBe(Math.max(stock, expected + 4))
    expect(requirements({ ...k, menus: k.menus.toReversed() }, { S: 1, R: n }).rows.AYM).toEqual(row)
  }
  expect(() => funds({ ...seed, cycleCase: { ...seed.cycleCase, fixedCycleCostIdr: 1_000_000_000 } }, 1)).toThrow()
  expect(() => requirements(seed, targets, { policy: { ...event.policy, prepHours: 16 } })).toThrow()
})
