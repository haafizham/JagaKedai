import type {PoolClient} from 'pg'
import {createHash,randomUUID} from 'node:crypto'
import Ajv from 'ajv/dist/2020'
import seed from '../../../fixtures/scenario.json'
import schema from '../../../contracts/scenario.schema.json'
import {setStore} from './store'

const validate=new Ajv({strict:false}).compile(schema)
export function checkSeed(data:typeof seed){
 const unique=(list:string[])=>new Set(list).size===list.length
 const ingredients=data.ingredients.map(i=>i.sku),suppliers=data.suppliers.map(s=>s.code),menus=data.menus.map(m=>m.sku)
 const key=(x:{supplier:string;ingredient:string})=>x.supplier+'-'+x.ingredient
 if(!validate(data)||data.version!=='JK3.0'||!unique(ingredients)||!unique(suppliers)||!unique(menus)||
  !unique(data.catalog.map(key))||!unique(data.priceDocument.map(key))||
  !unique(data.listings.map(l=>l.platform+'-'+l.menu))||
  !data.catalog.every(c=>ingredients.includes(c.ingredient)&&suppliers.includes(c.supplier))||
  !data.menus.every(m=>Object.keys(m.recipe).every(k=>ingredients.includes(k)))||
  !data.listings.every(l=>menus.includes(l.menu))||
  !Object.keys(data.targetPortions).every(m=>menus.includes(m))||
  !data.priceDocument.every(p=>data.catalog.some(c=>key(c)===key(p)&&c.packPriceIdr===p.oldPackPriceIdr&&c.packSize===p.packSize)))
  throw Error('Referensi data sintetis tidak cocok')
}
export async function seedStore(c:PoolClient,store:string){
 checkSeed(seed)
 await setStore(c,store)
 const q=(text:string,...values:unknown[])=>c.query(text,[store,...values])
 const {cashBalanceIdr,minimumReserveIdr,...settings}=seed.store
 await q('insert into stores(id,cash,reserve,settings) values ($1,$2,$3,$4)',cashBalanceIdr,minimumReserveIdr,settings)
 // No active policy or purchase target before the owner confirms.
 await q("insert into cycles(store_id,target,operating) values ($1,'{}',0)")
 const ingredients=new Map<string,string>(),menus=new Map<string,string>(),suppliers=new Map<string,string>()
 for(const i of seed.ingredients){
  const id=randomUUID()
  ingredients.set(i.sku,id)
  await q('insert into ingredients(store_id,id,sku,name,unit,stock,safety,opening_value,allowance_bps) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',id,i.sku,i.name,i.unit,i.stock,i.safetyStock,i.openingValueIdr,i.allowanceBps)
 }
 for(const m of seed.menus){
  const id=randomUUID()
  menus.set(m.sku,id)
  await q('insert into menu_items(store_id,id,sku,name,bundle) values($1,$2,$3,$4,$5)',id,m.sku,m.name,m.bundleCandidate)
  for(const [sku,qty] of Object.entries(m.recipe))
   await q('insert into recipe_items(store_id,menu_id,ingredient_id,qty) values($1,$2,$3,$4)',id,ingredients.get(sku),qty)
 }
 for(const l of seed.listings)
  await q(`insert into channel_listings(store_id,menu_id,platform,price,commission_bps,fixed_fee,tax_bps,promo_bps,commission_base,tax_mode,active)
   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,menus.get(l.menu),l.platform,l.priceIdr,l.commissionBps,l.fixedFeeIdr,l.taxOnCommissionBps,l.merchantPromoBps,l.commissionBase,l.feeTaxMode,l.active)
 for(const s of seed.suppliers){
  const id=randomUUID()
  suppliers.set(s.code,id)
  await q('insert into suppliers(store_id,id,code,name,position,shipping,minimum,lead_hours) values($1,$2,$3,$4,$5,$6,$7,$8)',id,s.code,s.name,s.order,s.shippingFeeIdr,s.minOrderIdr,s.leadTimeHours)
 }
 for(const item of seed.catalog){
  const id=randomUUID()
  await q('insert into catalog_items(store_id,id,supplier_id,ingredient_id,pack_size,price,moq,capacity) values($1,$2,$3,$4,$5,$6,$7,$8)',id,suppliers.get(item.supplier),ingredients.get(item.ingredient),item.packSize,item.packPriceIdr,item.moqPacks,item.stockPacks)
  await q("insert into catalog_versions(store_id,item_id,version,price,source) values($1,$2,1,$3,'SYNTHETIC')",id,item.packPriceIdr)
 }
 const digest=createHash('sha256').update(JSON.stringify(seed.priceDocument)).digest('hex')
 await q("insert into price_documents(store_id,version,digest,snapshot,status) values($1,1,$2,$3,'SAMPLE')",digest,JSON.stringify(seed.priceDocument))
 await q("insert into audit_logs(store_id,actor,kind,state_rev,reason) values($1,'SYSTEM','SEED',0,'SYNTHETIC')")
}
export async function inventory(c:PoolClient,store:string){
 const result=await c.query(`select i.sku as ingredient,i.unit,i.stock,i.safety as "safetyStock",0 as inbound,0 as need,0 as shortage,
  coalesce((select json_agg(json_build_object('supplier',s.code,'packSize',a.pack_size,'packPriceIdr',a.price,
   'stockPacks',a.capacity,'moqPacks',a.moq,'leadTimeHours',s.lead_hours,'sourceRef',a.id) order by s.position)
   from catalog_items a join suppliers s on (a.store_id,a.supplier_id)=(s.store_id,s.id)
   where (a.store_id,a.ingredient_id)=(i.store_id,i.id)),'[]') offers,
  coalesce((select json_agg(json_build_object('menu',m.sku,'qty',r.qty) order by m.sku)
   from recipe_items r join menu_items m on (r.store_id,r.menu_id)=(m.store_id,m.id)
   where (r.store_id,r.ingredient_id)=(i.store_id,i.id)),'[]') recipes
 from ingredients i where i.store_id=$1 order by i.sku`,[store])
 return result.rows
}
