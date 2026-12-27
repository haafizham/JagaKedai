import {reject} from '../security/http'
import {hash,type Tx} from './state'
import type {Entry} from '../domain/ledger'
import type {Draft} from './draft'
import type {Offer} from '../domain/supply'

export type Purchase=Draft['orders'][number]
export async function loadLedger(t:Tx,ingredients:{sku:string;stock:number}[],cash:number,opening:number){
 const ledger:Entry[]=[]
 const rows=(await t.q(`select p.*,s.code,h.amount held,h.capacity,h.closed_at,e.amount paid,c.digest,c.snapshot approved,j.status delivery,
 (select json_agg(json_build_object('sku',i.sku,'packs',l.packs,'price',l.price,'qty',b.qty) order by i.sku)
 from po_lines l join ingredients i on (l.store_id,l.ingredient_id)=(i.store_id,i.id)
 left join stock_entries b on (b.store_id,b.po_id,b.line_id,b.ingredient_id)=(l.store_id,l.po_id,l.id,l.ingredient_id)
 where (l.store_id,l.po_id)=(p.store_id,p.id)) items
 from purchase_orders p join suppliers s on (s.store_id,s.id)=(p.store_id,p.supplier_id)
 join checkpoints c on (c.store_id,c.id)=(p.store_id,p.checkpoint_id)
 left join reservations h on (h.store_id,h.po_id)=(p.store_id,p.id)
 left join cash_entries e on (e.store_id,e.po_id)=(p.store_id,p.id)
 left join notification_jobs j on (j.store_id,j.po_id,j.kind)=(p.store_id,p.id,'ORDER')
 where p.store_id=$1 and p.status not in ('CANCELLED','REJECTED') order by p.id for update of p`)).rows
 const stop=():never=>reject(409,'LOCKED_CONTEXT_REQUIRED')
 let balance=opening
 for(const row of rows){
  const po:Purchase=row.snapshot
  const received=row.status==='RECEIVED',paid=row.paid!==null
  if(!row.delivery||po.supplier!==row.code||row.digest!==hash(row.approved)||
   !(row.approved as Draft).orders.some(a=>hash(a)===hash(po))||Number(row.amount)!==po.totalIdr||
   Number(row.held)!==po.totalIdr||!!row.closed_at!==received||hash(row.capacity)!==hash(po.lines)||
   (paid&&Number(row.paid)!==-po.totalIdr)||(received&&!paid)||row.items?.length!==po.lines.length)stop()
  for(const l of po.lines){
   const item=row.items.find((a:{sku:string})=>a.sku===l.ingredient)
   if(!item||item.price!==l.packPriceIdr||item.packs!==l.packs||item.qty!==(received?l.packSize*l.packs:null))stop()
   if(received)ingredients.find(i=>i.sku===l.ingredient)!.stock-=item.qty
  }
  if(paid)balance-=po.totalIdr
  ledger.push({id:row.id,rev:row.rev,paid,status:row.status,arrivalHour:row.eta,totalIdr:po.totalIdr,
   replaceable:!paid&&['APPROVED','SENT'].includes(row.status),lines:po.lines,shippingFeeIdr:po.shippingIdr})
 }
 if(balance!==cash||ingredients.some(i=>i.stock<0))stop()
 return ledger
}

export async function constraints(t:Tx,catalog:Offer[],suppliers:{code:string;leadTimeHours:number}[],sources:string[]){
 const excluded:string[]=[]
 const rows=await t.q("select event_id,snapshot from constraints where store_id=$1 and status='ACTIVE' and (expires_at is null or expires_at>now()) order by created_at,id")
 for(const {event_id,snapshot:s} of rows.rows){
  sources.push(event_id)
  if(s.kind==='REJECT')excluded.push(s.supplier)
  if(s.kind==='DELAY')suppliers.find(a=>a.code===s.supplier)!.leadTimeHours=s.newLeadHours
  if(s.kind==='PARTIAL')catalog.find(a=>a.supplier===s.supplier&&a.ingredient===s.ingredient)!.stockPacks=s.packs
 }
 return excluded
}
