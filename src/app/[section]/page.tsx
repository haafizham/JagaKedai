import Link from 'next/link'
import {notFound} from 'next/navigation'
import {PackageOpen,ArrowRight} from 'lucide-react'
import {Inventory} from '@/components/stock'
import seed from '../../../fixtures/scenario.json'
const {listings,menus}=seed
import {idr} from '@/lib/format'

const pages={pesanan:'Pesanan',menu:'Menu',stok:'Stok',riwayat:'Riwayat',tentang:'Tentang JagaKedai'}
type Props={params:Promise<{section:string}>;searchParams:Promise<{kanal?:string}>}
async function pageInfo(params:Props['params']){
 const {section}=await params
 if(!Object.hasOwn(pages,section))notFound()
 return {section,title:pages[section as keyof typeof pages]}
}
export async function generateMetadata({params}:Props){return {title:(await pageInfo(params)).title}}

const channels=['GoFood','GrabFood','ShopeeFood']
function Menu({channel}:{channel?:string}){
 const active=channels.find(n=>n===channel)??channels[0]!
 return <section className="card">
  <h2>Harga jual contoh</h2><p className="muted">Pilih kanal untuk melihat harga sebelum potongan. Analisis margin belum tersedia.</p>
  <div className="choices">{channels.map(n=><Link key={n} aria-current={active===n?'true':undefined} className="jk-hit" href={'/menu?kanal='+n}>{n}</Link>)}</div>
  <dl>{listings.filter(l=>l.platform===active.toUpperCase()).map(row=><div key={row.menu}>
   <dt>{menus.find(m=>m.sku===row.menu)?.name}</dt><dd data-qa-critical>{idr(row.priceIdr)}</dd>
  </div>)}</dl>
 </section>
}
function About(){
 return <div className="stack">
  <section className="card">
   <h2>Simulasi kedai fiktif</h2>
   <p>JagaKedai 3.3.1 membantu Anda menyiapkan belanja. Di Beranda, pilih contoh klasik atau pesanan acara. Buka Stok untuk membandingkan harga bahan.</p>
   <h3>Mode manual</h3><p>AI dan pengiriman pesan nonaktif. Tidak ada pembayaran atau pesanan nyata. Perhitungan dan persetujuan belum tersedia.</p>
   <h3>Data sesi</h3><p>Gunakan data contoh saja. Sesi lokal memakai cookie selama 72 jam. Menghapus cookie memutus akses. Penghapusan data di server belum tersedia dari layar ini.</p>
   <h3>Sumber</h3><p>Data sintetis JK3.0 dan JK3.2. Ikon Lucide berlisensi ISC dan MIT.</p>
   <a className="jk-hit textlink" href="/lucide-license.txt">Baca lisensi ikon</a>
  </section>
 </div>
}
export default async function Section({params,searchParams}:Props){
 const {section,title}=await pageInfo(params)
 const orders=section==='pesanan'
 return <div className="section">
  <p className="eyebrow">Kedai fiktif · Manual</p>
  <h1 tabIndex={-1}>{title}</h1>
  {section==='menu'?<Menu channel={(await searchParams).kanal}/>:section==='stok'?<Inventory/>:section==='tentang'?<About/>:
   <section className="card empty">
    <PackageOpen size={56} aria-hidden strokeWidth={1.5}/>
    <h2>{orders?'Belum ada pesanan pembelian (PO)':'Belum ada transaksi'}</h2>
    <p className="muted">{orders?'Pesanan simulasi akan muncul setelah rencana belanja disetujui. Persetujuan belum tersedia.':'Riwayat kas dan keputusan pemilik belum tersedia. Anda bisa meninjau stok awal.'}</p>
    <Link className="jk-hit action" href={orders?'/':'/stok'}>{orders?'Siapkan target produksi':'Periksa stok'}<ArrowRight size={20} aria-hidden/></Link>
   </section>}
 </div>
}
