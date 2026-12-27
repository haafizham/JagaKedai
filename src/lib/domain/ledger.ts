import { available, funds, integer, requireValue, unique, type Order } from './supply'
import type { Market, Plan } from './check-plan'

export type Entry = Order & { rev: number; paid: boolean; replaceable: boolean; totalIdr: number }
type Snapshot = Parameters<typeof funds>[0] & Pick<Market, 'catalog' | 'suppliers'> & {
  initialPortions: number; ledger: Entry[]; excluded: string[]
}

// Opening physical stock, current cash and the complete active PO set at one revision.
// Only the server may identify an unpaid group as eligible for replacement.
export function reconcile(k: Snapshot) {
  const retained: Entry[] = [], replacements = new Map<string, Entry>()
  const excluded = new Set(k.excluded)
  requireValue(Array.isArray(k.ledger))
  available(k.catalog, k.ledger)
  const active = unique(k.ledger, o => o.lines[0]!.supplier)
  for (const [code, po] of active) {
    integer(po.rev, 1, 2147483647)
    requireValue(k.suppliers.some(s => s.code === code) && typeof po.paid === 'boolean' &&
      typeof po.replaceable === 'boolean')
    const amount = po.lines.reduce((n, line) => n + line.packPriceIdr * line.packs, po.shippingFeeIdr)
    requireValue(integer(amount, 1) === po.totalIdr)
    if (po.replaceable) {
      requireValue(!po.paid && (po.status === 'SENT' || po.status === 'APPROVED'))
      replacements.set(code, po)
    } else {
      retained.push(po)
      excluded.add(code)
    }
  }
  const cash = funds(k, k.initialPortions, retained)
  return { retained, replacements, excluded: [...excluded], cash }
}

export function changes(ledger: ReturnType<typeof reconcile>, market: Market, plan?: Plan) {
  const unchanged = ledger.retained.map(o => o.id), cancel: string[] = [], changed: string[] = []
  for (const s of market.suppliers) {
    const old = ledger.replacements.get(s.code)
    const lines = plan?.lines.filter(l => l.supplier === s.code)
    if (!lines?.length) {
      if (old) cancel.push(old.id)
      continue
    }
    const same = old && old.shippingFeeIdr === s.shippingFeeIdr && old.lines.length === lines.length &&
      old.arrivalHour === (market.now ?? 0) + s.leadTimeHours &&
      lines.every(l => old.lines.some(p => p.ingredient === l.ingredient && p.packSize === l.packSize &&
        p.packs === l.packs && p.packPriceIdr === l.packPriceIdr && p.version === l.version))
    if (same) unchanged.push(old.id)
    else changed.push(s.code)
  }
  return { unchanged, cancel, changed }
}
