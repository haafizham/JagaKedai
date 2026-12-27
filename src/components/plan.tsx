'use client'
import {useState} from 'react'
import {CookingPot,CalendarDays,Wallet,Clock3} from 'lucide-react'
import seed from '../../fixtures/scenario.json'
const {menus,targetPortions,store}=seed
import event from '../../fixtures/recovery.json'
import {idr,parseBudget} from '@/lib/format'

const policy=event.policy
const order=policy.commitments[0]!
const flex=policy.flexibility[0]!
const name=(sku:string)=>menus.find(m=>m.sku===sku)?.name
export function Plan(){
 const [example,choose]=useState<'classic'|'event'>()
 const [budget,setBudget]=useState('')
 const [allow,setAllow]=useState(false)
 const [blurred,blur]=useState(false)
 const amount=parseBudget(budget)
 const invalid=blurred&&budget!==''&&amount===null
 function select(kind:'classic'|'event'){
  choose(kind)
  setBudget(kind==='event'?String(event.budgetLimitIdr):'')
  setAllow(kind==='event'&&policy.allowBudgetPreview)
  blur(true)
 }
 return <section className="card plan" aria-label="Isian rencana manual">
  <div className="row"><h2>Target produksi</h2><span className="tag">Manual</span></div>
  <p className="muted">Pilih satu contoh untuk mengisi target.</p>
  <div className="choices">
   <button data-testid="target-example" aria-pressed={example==='classic'} onClick={()=>select('classic')}><CookingPot aria-hidden/>Contoh klasik</button>
   <button aria-pressed={example==='event'} onClick={()=>select('event')}><CalendarDays aria-hidden/>Contoh pesanan acara</button>
  </div>
  <div role="status">{example&&<>
   <dl>{Object.entries(targetPortions).map(([sku,n])=><div key={sku}><dt>{name(sku)}</dt><dd>{n} porsi</dd></div>)}</dl>
   {example==='event'&&<div className="tip">
    <h3>Pesanan acara kampus</h3>
    <p>{order.committedPortions} porsi {name(order.menu)} wajib dipenuhi. Pesanan sudah dibayar.</p>
    <p>Siap dalam {order.fulfillmentDeadlineHours} jam, termasuk {policy.prepHours} jam persiapan. Minimum {name(flex.menu)} fleksibel hingga {flex.minimumRequiredPortions} porsi.</p>
    <p>Prioritas contoh ini mempertahankan jumlah porsi.</p>
   </div>}
  </>}</div>
  <hr/>
  <h2>Dana</h2>
  <div className="reserve"><Wallet size={20} aria-hidden/>Cadangan minimum <strong data-qa-critical>{idr(store.minimumReserveIdr)}</strong></div>
  <label htmlFor="budget">Batas belanja dalam rupiah <span className="muted">(opsional)</span></label>
  <input id="budget" inputMode="numeric" data-testid="budget-idr" aria-describedby="hint" aria-invalid={invalid}
    value={budget} onChange={e=>{setBudget(e.target.value);blur(false)}} onBlur={()=>blur(true)}/>
  <p id="hint" className={invalid?'invalid':'meta'}>{invalid?'Masukkan angka bulat dari 0 sampai 1.000.000.000 tanpa tanda baca.':
   blurred&&amount!==null?idr(amount):'Contoh 3400000 untuk Rp3.400.000.'}</p>
  {example==='event'&&<label className="jk-hit permit"><input type="checkbox" checked={allow} onChange={e=>setAllow(e.target.checked)}/>Tampilkan usulan kenaikan batas untuk ditinjau. Belanja tetap perlu persetujuan.</label>}
  <hr/>
  <button className="action" disabled aria-describedby="waiting" data-testid="manual-plan">Hitung tanpa AI</button>
  <p className="meta wait" id="waiting"><Clock3 aria-hidden size={20}/>Perhitungan belum tersedia. Isian ini belum disimpan.</p>
 </section>
}
