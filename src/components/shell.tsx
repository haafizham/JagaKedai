'use client'
import {createContext,useEffect,useRef,useState} from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {usePathname} from 'next/navigation'
import {House,ClipboardList,Utensils,Boxes,History,Info,Ellipsis,X,FlaskConical} from 'lucide-react'
import mark from '../../ui/mark.svg'
import {send} from '@/lib/api/client'
import type {components} from '@/lib/api/types'

type Inventory=components['schemas']['InventoryPage']
export const Stock=createContext<Inventory['items']>([])
const links=[['/','Beranda',House],['/pesanan','Pesanan',ClipboardList],['/menu','Menu',Utensils],['/stok','Stok',Boxes],['/riwayat','Riwayat',History],['/tentang','Tentang',Info]] as const

function Header({path}:{path:string}){
 const dialog=useRef<HTMLDialogElement>(null)
 const bar=useRef<HTMLElement>(null)
 const more=useRef<HTMLButtonElement>(null)
 const [small,setSmall]=useState(false)
 useEffect(()=>{
  const media=matchMedia('(max-width: 767px)')
  const size=()=>{
   if(!media.matches)dialog.current?.close()
   setSmall(media.matches)
   document.documentElement.style.setProperty('--jk-nav-height',media.matches?bar.current!.offsetHeight+'px':'0px')
  }
  size()
  const observer=new ResizeObserver(size)
  observer.observe(bar.current!)
  media.addEventListener('change',size)
  return ()=>{observer.disconnect();media.removeEventListener('change',size)}
 },[])
 const items=links.map(([href,label,Icon])=>
  <Link key={href} href={href} className="jk-hit" aria-current={path===href?'page':undefined}
   onClick={()=>dialog.current?.close()}><Icon aria-hidden size={20}/>{label}</Link>)
 return <header>
  <div className="wrap top">
   <Link href="/" className="brand jk-hit" aria-label="JagaKedai, Beranda"><Image src={mark} unoptimized width={36} height={36} alt=""/>JagaKedai</Link>
   <nav ref={bar} aria-label="Utama">
    {items.slice(0,4)}
    {small?<button ref={more} aria-haspopup="dialog" aria-current={['/tentang','/riwayat'].includes(path)?'true':undefined}
     onClick={()=>dialog.current?.showModal()}><Ellipsis size={20} aria-hidden/>Lainnya</button>:items.slice(4)}
   </nav>
   <span className="mode" data-testid="demo-label"><FlaskConical size={20} aria-hidden/>Simulasi</span>
   {small&&<dialog ref={dialog} aria-labelledby="more-title" onClose={()=>{if(!dialog.current?.open&&document.activeElement===document.body)more.current?.focus()}}>
    <div className="row"><h2 id="more-title">Lainnya</h2><button aria-label="Tutup navigasi" onClick={()=>dialog.current?.close()}><X aria-hidden/></button></div>
    {items.slice(4)}
   </dialog>}
  </div>
 </header>
}

async function bootstrap():Promise<Inventory>{
 const session=await send('session',{key:crypto.randomUUID(),body:{}})
 if(!session.ok)throw Error(String(session.status))
 const inventory=await send('inventory',{})
 if(!inventory.ok)throw Error(String(inventory.status))
 return inventory.json()
}
export function Shell({children}:{children:React.ReactNode}){
 const path=usePathname()
 const prev=useRef(path)
 const pending=useRef<Promise<Inventory>|null>(null)
 const [data,setData]=useState<Inventory>()
 const [error,setError]=useState('')
 useEffect(()=>{
  let current=true
  pending.current??=bootstrap()
  pending.current.then(d=>{if(current)setData(d)}).catch(e=>{
   if(current)setError(e.message==='429'?'Batas sesi per jam tercapai. Coba lagi satu jam lagi.':'Sesi belum siap. Periksa koneksi dan muat ulang halaman.')
  })
  return ()=>{current=false}
 },[])
 useEffect(()=>{
  if(prev.current!==path){
   prev.current=path
   document.querySelector<HTMLElement>('main h1')?.focus({preventScroll:true})
  }
 },[path])
 return <>
  <a className="skip" href="#utama">Lewati ke isi utama</a>
  <Header path={path}/>
  <main id="utama" className="wrap" aria-label="Isi utama" data-ready={!!data} tabIndex={-1}>
   {data?<Stock.Provider value={data.items}>{children}</Stock.Provider>:
     error?<div role="alert" className="card"><h1>Sesi belum tersedia</h1><p>{error}</p><button className="action" onClick={()=>location.reload()}>Muat ulang</button></div>:
     <p role="status">Menyiapkan data kedai…</p>}
  </main>
 </>
}
