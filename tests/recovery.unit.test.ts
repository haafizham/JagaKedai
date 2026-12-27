import { expect, test } from 'vitest'
import seed from '../fixtures/scenario.json'
import event from '../fixtures/recovery.json'
import { funds, updatePrices, requirements, type Order } from '@/lib/domain/supply'
import { shortages, solve, work } from '@/lib/domain/procurement'
import { searchRecovery, narrowScope, type Entry, type SearchInput } from '@/lib/domain/recovery'

function input(): SearchInput {
  return structuredClone({ ...seed, catalog, recovery: event, basisRev: 1, initialPortions: 250,
    excluded: ['SUP-UNGGAS'], ledger: [] })
}

test('F29 gabungan dua komitmen, lantai dan tenggat minimum berlaku bersama', () => {
  const k = input(), p = k.recovery.policy
  const c = p.commitments[0]!
  p.commitments = [{ ...c, committedPortions: 51 }, { ...c, ref: 'dua', committedPortions: 29,
    commitmentStatus: 'DEPOSIT', fulfillmentDeadlineHours: 14 }]
  p.flexibility.push({ menu: 'GBJ', minimumRequiredPortions: 70 })
  const r = searchRecovery(k)
  expect(r).toMatchObject({ evaluated: 41, deadline: 12, floors: { GBJ: 80, GKL: 0, PGO: 60 } })
  expect(r.rows.every(x => x.portions.GBJ === 80 && x.committed === 80)).toBe(true)
  p.commitments[1]!.committedPortions++
  expect(() => searchRecovery(k)).toThrow('COMMITMENT')
  p.commitments[1]!.committedPortions--
  p.prepHours = 15
  expect(searchRecovery(k).status).toBe('DEADLINE')
  p.prepHours = 2
  p.flexibility.push(p.flexibility[0]!)
  expect(() => searchRecovery(k)).toThrow()
})

test('F30 41 komposisi, lompatan minyak dan dua gangguan dengan basis berbeda', () => {
  const k = input(), r = searchRecovery(k)
  expect(r).toMatchObject({ status: 'READY', exhaustive: true, evaluated: 41 })
  expect(r.rows.map(x => x.total)).toEqual(Array.from({ length: 41 }, (_, i) => 250 - i))
  const a = r.rows.find(x => x.total === 235)!, b = r.rows.find(x => x.total === 242)!
  expect(a).toMatchObject({ amount: 3385100, add: 0, short: { MNY: 6975 }, freeAfter: 839900 })
  expect(b).toMatchObject({ amount: 3401600, add: 1600, freeAfter: 823400, status: 'PREVIEW_ONLY' })
  expect([b.total - a.total, b.amount - a.amount, k.recovery.budgetLimitIdr - a.amount]).toEqual([7, 16500, 14900])
  const oil = (n: number) => r.rows.find(x => x.total === n)!.plan!.lines
    .filter(l => l.ingredient === 'MNY').map(l => [l.packSize, l.packs, l.costIdr])
  expect(oil(235)).toEqual(expect.arrayContaining([[2000, 3, 108000], [1000, 1, 19500]]))
  expect(oil(236)).toEqual([[2000, 4, 144000]])
  expect(r.rows.find(x => x.total === 236)!.short.MNY).toBe(7010)
  expect(r.rows.filter(x => x.amount === b.amount).map(x => x.total)).toEqual([242,241,240,239,238,237,236])
  k.excluded.push('SUP-TANI')
  k.basisRev++
  const second = searchRecovery(k)
  expect(second.rows.find(x => !x.add)).toMatchObject({ total: 234, amount: 3396800, basisRev: 2 })
  expect(b.basisRev).not.toBe(second.basisRev)
})

test.each([[3401599,235],[3401600,242],[3401601,242],[3385099,234],[3385100,235],[3385101,235]])(
  'F30 batas %i menghasilkan %i', (budget, expected) => {
    const k = input()
    k.recovery.budgetLimitIdr = budget!
    expect(searchRecovery(k).rows.find(x => !x.add)?.total).toBe(expected)
  })

test('F31 larangan preview dan batas kerja tidak mengubah masukan atau menerbitkan baris parsial', () => {
  const k = input()
  k.recovery.policy.flexibility[0]!.minimumRequiredPortions = 33
  k.recovery.policy.allowBudgetPreview = false
  const copy = structuredClone(k)
  expect(searchRecovery(k)).toMatchObject({ status: 'NO_FEASIBLE_OPTION', exhaustive: true, evaluated: 8, rows: [] })
  expect(k).toEqual(copy)
  k.recovery.policy.allowBudgetPreview = true
  expect(searchRecovery(k).status).toBe('PREVIEW_ONLY')
  for (const limits of [{ maxVisits: 1 }, { expired: () => true }])
    expect(searchRecovery(k, limits)).toMatchObject({ status: 'SEARCH_LIMIT', exhaustive: false, rows: [] })
})

test('G39 pecah 2501 setelah jawaban LIMIT sah, 82 komposisi tanpa perubahan lain', () => {
  const k = input()
  k.recovery.policy.flexibility.push({ menu: 'PGO', minimumRequiredPortions: 0 })
  const limit = searchRecovery(k)
  expect(limit).toMatchObject({ status: 'SEARCH_LIMIT', evaluated: 0, rows: [], suggestions: { PGO: 12 } })
  const question = { kind: 'LIMIT', owner: true, runRev: 4, questionId: 'q', constraintSetRef: 'c1' }
  const answer = { runRev: 4, questionId: 'q', narrowScope: { menu: 'PGO', basisRev: 1, newFloor: 59 } }
  for (const change of [{ owner: false }, { kind: 'OTHER' }, { runRev: 3 }, { questionId: 'old' }])
    expect(() => narrowScope(k, { ...question, ...change }, answer, 'c2')).toThrow()
  for (const patch of [{ newFloor: 0 }, { newFloor: 61 }, { menu: 'GSI' }, { basisRev: 0 }])
    expect(() => narrowScope(k, question, { ...answer, narrowScope: { ...answer.narrowScope, ...patch } }, 'c2')).toThrow()
  const next = narrowScope(k, question, answer, 'c2')
  expect(next.constraintSetRef).toBe('c2')
  expect(next.input.recovery.budgetLimitIdr).toBe(k.recovery.budgetLimitIdr)
  const r = searchRecovery(next.input)
  expect(r).toMatchObject({ evaluated: 82, exhaustive: true, floors: { PGO: 59 } })
  expect(new Set(r.rows.map(x => JSON.stringify(x.portions))).size).toBe(82)
  expect(k.recovery.policy.flexibility[1]!.minimumRequiredPortions).toBe(0)
})

function locked(entry: Entry) {
  const k = input()
  k.targetPortions.GKL = 32
  k.recovery.policy.flexibility = []
  k.ledger = [entry]
  if (entry.paid) k.store.cashBalanceIdr -= entry.totalIdr
  return searchRecovery(k)
}

test('G39 Kemas 13/14 jam, pembayaran dan penerimaan terpisah, PO terikat tak digandakan', () => {
  const old = order('SUP-KEMAS')
  for (const paid of [true, false]) for (const status of ['CONFIRMED','RECEIVED'] as const) {
    const r = locked({ ...old, paid, status })
    expect(r.rows[0]).toMatchObject({ amount: 3401600, newIdr: 3121600, freeAfter: 823400 })
    expect(r.rows[0]!.plan!.lines.some(l => l.supplier === 'SUP-KEMAS')).toBe(false)
  }
  expect(locked({ ...old, arrivalHour: 14 })).toMatchObject({ late: [old.id], rows: [{ amount: 3693600 }] })
  expect(locked({ ...old, totalIdr: old.totalIdr - 1 }).status).toBe('LOCKED_CONTEXT_REQUIRED')
  expect(locked({ ...old, replaceable: true }).status).toBe('LOCKED_CONTEXT_REQUIRED')
})

test('G39 Tani terlambat memblokir target ini walau batas dinaikkan', () => {
  const result = locked(order('SUP-TANI', 14))
  expect(result).toMatchObject({ status: 'INSUFFICIENT_CASH', rows: [], cashGap: {
    total: 242, held: 1203000, newIdr: 3486700, missingIdr: 464700 } })
})

const catalog = updatePrices(seed.catalog, seed.priceDocument, 2)
const initial = solve({ ...seed, catalog, deadline: 13 }, shortages(requirements(seed, seed.targetPortions))).plan!
function order(supplier: string, arrivalHour = 13) {
  const lines = initial.lines.filter(l => l.supplier === supplier)
  const shippingFeeIdr = seed.suppliers.find(s => s.code === supplier)!.shippingFeeIdr
  return { id: 'PO_' + supplier, rev: 1, status: 'CONFIRMED' as Order['status'], arrivalHour, lines, shippingFeeIdr,
    totalIdr: initial.itemsBySupplierIdr[supplier]! + shippingFeeIdr, paid: false, replaceable: false }
}

test('G39 kas kini sudah dikurangi pembayaran sebelum penerimaan', () => {
  const paid = { ...order('SUP-KEMAS'), paid: true }
  const k = { ...seed, store: { ...seed.store, cashBalanceIdr: seed.store.cashBalanceIdr - paid.totalIdr } }
  expect(funds(k, 250, [paid], event.budgetLimitIdr)).toMatchObject({ paid: 280000, held: 0, free: 3945000 })
})

test('F29 edit manual atau lanjut tanpa policy eksplisit tetap menjaga lantai', () => {
  const k = input()
  k.recovery.policy.flexibility[0]!.minimumRequiredPortions = 25
  for (const [menu, qty] of Object.entries({ GKL: 24, PGO: 59, GBJ: 79, NKC: 41 }))
    expect(() => requirements(k, { ...k.targetPortions, [menu]: qty })).toThrow()
  expect(requirements(k, { ...k.targetPortions, GKL: 25 }).prepared).toBe(235)
})

test('G39 identitas, izin pemasok baru dan perubahan SENT saja', () => {
  const k = input()
  const old = order('SUP-KEMAS', 12)
  expect(locked({ ...old, rev: 0 }).status).toBe('LOCKED_CONTEXT_REQUIRED')
  k.ledger = [old, old]
  expect(searchRecovery(k).status).toBe('LOCKED_CONTEXT_REQUIRED')
  k.ledger = [old]
  k.excluded.push('SUP-KEMAS')
  expect(searchRecovery(k).rows[0]!.amount).toBe(3516550)
  k.excluded.pop()
  k.ledger = [old, order('SUP-TANI', 8), order('SUP-SERBA', 4)]
    .map(o => ({ ...o, status: 'SENT', replaceable: true }))
  expect(searchRecovery(k).rows[0]!.changes).toEqual({
    changed: ['SUP-SERBA'], unchanged: ['PO_SUP-TANI','PO_SUP-KEMAS'], cancel: [] })
})

test('F31 alokasi kunjungan kumulatif habis sesudah satu hasil, pembatalan juga membuang hasil', () => {
  const k = input(), b = work()
  solve({ ...k, deadline: 13 }, shortages(requirements(k, k.targetPortions)), b)
  const first = 2_000_000 - b.remaining
  const cut = searchRecovery(k, { maxVisits: first })
  expect(cut).toMatchObject({ evaluated: 1, status: 'SEARCH_LIMIT', reason: 'VISITS', rows: [] })
  let ticks = 0
  expect(searchRecovery(k, { expired: () => ++ticks > first + 2 })).toMatchObject({
    evaluated: 1, status: 'SEARCH_LIMIT', reason: 'TIME', rows: [] })
})

test('F30 G39 enumerasi tanpa cache pada 20 variasi', () => {
  let random = 123
  const next = () => random = (random * 16807) % 2147483647
  for (let i = 0; i < 20; i++) {
    const k = input()
    k.basisRev += i
    k.recovery.policy.flexibility = [
      { menu: 'PGO', minimumRequiredPortions: 58 }, { menu: 'GKL', minimumRequiredPortions: 38 }]
    k.ingredients.find(x => x.sku === 'MNY')!.stock += next() % 2000
    k.suppliers[3]!.shippingFeeIdr += next() % 20000
    for (const o of k.catalog) o.packPriceIdr += next() % 100
    const r = searchRecovery(k)
    const expected = []
    for (let g = 40; g >= 38; g--) for (let p = 60; p >= 58; p--) {
      const target = { ...k.targetPortions, PGO: p, GKL: g }
      const plan = solve({ ...k, deadline: 13 }, shortages(requirements(k, target))).plan!
      expected.push([g, p, plan.totalIdr])
    }
    expect(r.rows.map(x => [x.portions.GKL, x.portions.PGO, x.amount])).toEqual(expected)
  }
})

test('F31 stok cukup tanpa PO kosong, produksi nol dilewati', () => {
  const k = input()
  k.ingredients.forEach(i => i.stock = 1000000)
  k.targetPortions = { GKL: 2 }
  k.recovery.policy.commitments = []
  const r = searchRecovery(k)
  expect(r.rows.map(x => [x.total, x.amount, x.plan])).toEqual([[2,0,undefined],[1,0,undefined]])
})
