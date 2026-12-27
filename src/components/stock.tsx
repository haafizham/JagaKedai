'use client'
import {useState,useContext} from 'react'
import {FileText} from 'lucide-react'
import {Stock} from './shell'
import {send} from '@/lib/api/client'
import type {components} from '@/lib/api/types'
import seed from '../../fixtures/scenario.json'
const {ingredients}=seed
import {idr} from '@/lib/format'

const find=(sku:string)=>ingredients.find(i=>i.sku===sku)
export function Inventory(){
 const stock=useContext(Stock)
 const [doc,setDoc]=useState<components['schemas']['DocumentPage']>()
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState(false)
 async function load(){
  setBusy(true)
  setError(false)
  try{
   const sample=await send('sample',{key:crypto.randomUUID(),body:{mode:'MANUAL'}})
   if(!sample.ok)throw Error()
   const id=(await sample.json()).resourceId
   const response=await send('document',{id})
   if(!response.ok)throw Error()
   setDoc(await response.json())
  }catch{setError(true)}finally{setBusy(false)}
 }
 return <div className="stack">
  <section className="card" aria-busy={busy}>
   <h2>Harga pemasok</h2>
   <p className="muted">Periksa daftar harga contoh secara manual. Harga kedai tetap sama.</p>
   <button className="action" onClick={load} disabled={busy} data-testid="price-sample-manual"><FileText aria-hidden size={20}/>{busy?'Memuat…':'Buka contoh harga'}</button>
   {error&&<p role="alert" className="invalid">Harga belum dapat dimuat. Periksa sesi dan coba lagi.</p>}
   <div role="status">{doc&&<>
    <dl>{doc.items.map(line=><div key={line.ingredient} data-testid="price-row"><dt>{find(line.ingredient)?.name} · {line.packSize} {find(line.ingredient)?.unit}</dt>
     <dd>Lama {idr(line.oldPackPriceIdr)}<br/>Baru {idr(line.newPackPriceIdr)}</dd></div>)}</dl>
    <p className="meta">Konfirmasi perubahan harga belum tersedia.</p>
   </>}</div>
  </section>
  <section className="card"><h2>Stok tersedia</h2>
   <dl>{stock.map(row=><div key={row.ingredient}><dt>{find(row.ingredient)?.name}</dt><dd>{row.stock.toLocaleString('id-ID')} {row.unit}</dd></div>)}</dl>
  </section>
 </div>
}
