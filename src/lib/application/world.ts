import seed from '../../../fixtures/scenario.json'
import {loadLedger,constraints} from './ledger'
import {available,offerId,requirements,updatePrices,type Offer} from '../domain/supply'
import {listings,fixes} from '../domain/menu'
import {valuation} from '../domain/valuation'
import {inventory} from '../db/seed'
import {audit,bump,enqueue,hash,receipt,type Tx,type S} from './state'
import {reject} from '../security/http'

export async function world(t:Tx){
 const s=await t.one('select * from stores where id=$1')
 const cycle=await t.one(`select *, (select (snapshot->>'initialPortions')::int from checkpoints
  where store_id=$1 and kind='PURCHASE' and status='APPROVED' order by basis_rev limit 1) opening
  from cycles where store_id=$1 and active`)
 const store={...seed.store,...s.settings,cashBalanceIdr:Number(s.cash),minimumReserveIdr:Number(s.reserve)} as typeof seed.store
 const catalog: (Offer & {id:string;source:string})[]=(await t.q(`select a.id,v.id as source,s.code supplier,i.sku ingredient,a.pack_size "packSize",a.price::int "packPriceIdr",
  a.moq "moqPacks",a.capacity "stockPacks",v.version from catalog_items a
  join suppliers s on (s.store_id,s.id)=(a.store_id,a.supplier_id)
  join ingredients i on (i.store_id,i.id)=(a.store_id,a.ingredient_id)
  join lateral (select id,version,price from catalog_versions where store_id=a.store_id and item_id=a.id order by version desc limit 1) v on v.price=a.price
  where a.store_id=$1 order by s.position,i.sku`)).rows
 if(catalog.length!==seed.catalog.length)reject(409,'CATALOG')
 const offers=catalog.map(({supplier,ingredient,packSize,packPriceIdr,moqPacks,stockPacks,version})=>
  ({supplier,ingredient,packSize,packPriceIdr,moqPacks,stockPacks,version}))
 const items=(await t.q('select sku,stock,safety from ingredients where store_id=$1')).rows
 const ingredients=seed.ingredients.map(i=>{
  const row=items.find(a=>a.sku===i.sku)
  return {...i,stock:row!.stock as number,safetyStock:row!.safety as number}
 })
 const channels=(await t.q(`select m.sku,l.platform,l.price::int price,l.promo_bps from channel_listings l
 join menu_items m on (m.store_id,m.id)=(l.store_id,l.menu_id) where l.store_id=$1`)).rows
 const listings=seed.listings.map(l=>{
  const row=channels.find(a=>a.sku===l.menu&&a.platform===l.platform)!
  return {...l,priceIdr:Number(row.price),merchantPromoBps:Number(row.promo_bps)}
 })
 const ledger=await loadLedger(t,ingredients,store.cashBalanceIdr,seed.store.cashBalanceIdr)
 const sources=catalog.map(o=>o.source)
 const suppliers=structuredClone(seed.suppliers)
 const excluded=await constraints(t,offers,suppliers,sources)
 const kitchen={...seed,suppliers,ingredients,listings,store,catalog:offers,ledger,excluded,basisRev:t.rev,now:Number(cycle.virtual_hour)}
 return {kitchen,cycle,catalog,version:Number(s.catalog_version),sources}
}
export type World=Awaited<ReturnType<typeof world>>
export function margins(w:World){
 const k=w.kitchen
 const market={...k,deadline:k.store.productionLeadHours}
 const value=valuation(market)
 const options=fixes(k,value,seed.listings).flatMap(f=>{
  const {menu,platform}=f
  const beforeIdr=k.listings.find(l=>l.menu===menu&&l.platform===platform)!.priceIdr
  return [...(f.reprice?.allowed?[{action:'REPRICE',afterIdr:f.reprice.priceIdr}]:[]),
   ...(f.disablePromo?.allowed?[{action:'DISABLE_PROMO',afterIdr:beforeIdr}]:[])].map(a=>{
    const change={menu,platform,beforeIdr,...a}
    return {ref:hash([w.sources,k.basisRev,change]),change}
   })
 })
 const items=listings(k,value).map(row=>{
  const l=k.listings.find(l=>l.menu===row.menu&&l.platform===row.platform)!
  return {...row,priceIdr:l.priceIdr,fixedFeeIdr:l.fixedFeeIdr,basis:'CATALOG',basisRev:k.basisRev,
   optionRefs:options.filter(o=>o.change.menu===row.menu&&o.change.platform===row.platform).map(o=>o.ref)}
 })
 return {items,options}
}
export async function prices(t:Tx,id:string){
 const doc=await t.one("select * from price_documents where store_id=$1 and id=$2 for update",id)
 if(doc.status!=='SAMPLE'||hash(doc.snapshot)!==hash(seed.priceDocument))reject(409,'STALE')
 const w=await world(t),version=w.version+1
 updatePrices(w.kitchen.catalog,doc.snapshot,version)
 for(const [index,line] of seed.priceDocument.entries()){
  const item=w.catalog.find(a=>offerId(a)===offerId(line))!
  const source=await t.one(`insert into source_events(store_id,document_id,kind,location,payload)
   values($1,$2,'PRICE',$3,$4) returning id`,id,'Baris '+(index+1),line)
  await t.q('update catalog_items set price=$3,rev=rev+1 where store_id=$1 and id=$2',item.id,line.newPackPriceIdr)
  await t.q('insert into catalog_versions(store_id,item_id,version,price,source) values($1,$2,$3,$4,$5)',item.id,version,line.newPackPriceIdr,source.id)
 }
 await t.q("update price_documents set status='CONFIRMED',rev=rev+1 where store_id=$1 and id=$2",id)
 await t.q('update stores set catalog_version=$2 where id=$1',version)
 await bump(t,'PRICE_CHANGE')
 const run=await enqueue(t,'PRICE_CHANGE',{},version)
 const review=margins(await world(t))
 await t.q("insert into agent_steps(store_id,run_id,turn,call_id,snapshot) values($1,$2,1,'margins',$3)",run,{basisRev:t.rev,items:review.items})
 await t.q("update agent_runs set status='COMPLETED',rev=rev+1 where store_id=$1 and id=$2",run)
 await audit(t,'PRICE_CHANGE',id,'CONFIRMED','OWNER',{before:String(w.version),after:String(version),run})
 return receipt(t,run,'CONFIRMED')
}
export async function settings(t:Tx,b:S['settingsInput']){
 const w=await world(t)
 const held=w.kitchen.ledger.reduce((n,p)=>n+(p.paid?0:p.totalIdr),0)
 if(b.minimumReserveIdr+held+Number(w.cycle.operating)>w.kitchen.store.cashBalanceIdr)reject(422,'RESERVE')
 const {minMarginBps,maxPriceIncreaseBps}=b
 await t.q('update stores set reserve=$2,settings=settings||$3::jsonb where id=$1',b.minimumReserveIdr,{minMarginBps,maxPriceIncreaseBps})
 await bump(t,'SETTINGS')
 await audit(t,'SETTINGS',w.cycle.id,'UPDATED','OWNER',{before:String(w.kitchen.store.minimumReserveIdr),after:String(b.minimumReserveIdr),minMarginBps,maxPriceIncreaseBps})
 return receipt(t,w.cycle.id,'UPDATED')
}
export async function stock(t:Tx,c:import('pg').PoolClient){
 const w=await world(t),k=w.kitchen
 const active=Object.keys(w.cycle.target).length>0
 const rows=active?requirements(k,w.cycle.target,{orders:k.ledger}).rows:{}
 const capacities=available(k.catalog,k.ledger)
 const items=await inventory(c,t.store)
 for(const item of items){
  const d=rows[item.ingredient]
  if(d)Object.assign(item,{stock:d.stock,need:d.need,shortage:d.short,inbound:d.inbound})
  for(const o of item.offers){
   const i=capacities.findIndex(a=>a.ingredient===item.ingredient&&a.supplier===o.supplier)
   o.stockPacks=capacities[i]!.stockPacks
   if(k.excluded.includes(o.supplier))o.stockPacks=0
   o.leadTimeHours=k.suppliers.find(s=>s.code===o.supplier)!.leadTimeHours
   o.sourceRef=w.catalog[i]!.source
  }
 }
 return {stateRev:t.rev,items}
}
