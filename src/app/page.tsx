import {Plan} from '@/components/plan'
import {Store,ArrowRight,ClipboardList,PackageOpen,ShieldCheck} from 'lucide-react'
import Link from 'next/link'
import seed from '../../fixtures/scenario.json'
const {store}=seed

export default function Home(){
 return <>
  <p className="eyebrow"><Store aria-hidden size={20}/>{store.name.replace(' (fiktif)','')} · {store.city}</p>
  <h1 tabIndex={-1}>Rencana belanja</h1>
  <p className="lead">Tentukan target produksi dan batas belanja. Semua data di sini fiktif.</p>
  <div className="grid-plan">
   <Plan/>
   <aside aria-label="Panduan dan status">
    <details open className="card steps">
     <summary>Langkah belanja</summary>
     <ol>
      <li><ClipboardList aria-hidden/><div><b>Siapkan target</b><p>Pilih contoh untuk mulai.</p></div></li>
      <li><PackageOpen aria-hidden/><div><b>Periksa stok</b><p>Cek bahan dan harga pemasok.</p></div></li>
      <li><ShieldCheck aria-hidden/><div><b>Tinjau sebelum menyetujui</b><p>Pesanan perlu persetujuan Anda.</p></div></li>
     </ol>
    </details>
    <div className="tip"><h2>Belum ada pesanan</h2><p>Bandingkan harga lama dengan contoh harga baru dari pemasok.</p>
    <Link className="textlink jk-hit" href="/stok">Uji perubahan harga <ArrowRight size={20} aria-hidden/></Link></div>
   </aside>
  </div>
 </>
}
