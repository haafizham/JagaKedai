import {randomUUID} from 'node:crypto'
import {trustedOrigin} from '../env'

export class Problem extends Error {
 constructor(readonly status:number,readonly code:string){super(code)}
}
export function reject(status:number,code:string):never {throw new Problem(status,code)}
export function failure(error:unknown){
 const {status,code}=error instanceof Problem?error:new Problem(503,'UNAVAILABLE')
 const message=({400:'Periksa data yang dimasukkan.',401:'Sesi tidak berlaku.',403:'Permintaan tidak diizinkan.',404:'Data tidak ditemukan.',409:'Muat ulang sebelum melanjutkan.',413:'Data terlalu besar.',415:'Gunakan JSON.',422:'Pilihan tidak sesuai.',429:'Batas permintaan tercapai.'} as Record<number,string>)[status]??'Layanan belum tersedia.'
 return Response.json({code,message,requestId:randomUUID(),retryable:status===503||status===429},{status,headers:{'Cache-Control':'private, no-store',...(status===429?{'Retry-After':'3600'}:{})}})
}
export function cookieHeader(token:string,origin:string){
 return 'jk_session='+token+'; Max-Age=259200; HttpOnly; SameSite=Lax; Path=/'+(trustedOrigin(origin).startsWith('https:')?'; Secure':'')
}
export function tokenFrom(headers:Headers){
 const parts=(headers.get('cookie')??'').split(';').map(p=>p.trim()).filter(p=>p.startsWith('jk_session='))
 if(parts.length>1||headers.has('authorization'))reject(403,'AUTH')
 const token=parts[0]?.slice('jk_session='.length)
 if(token!==undefined&&!/^[A-Za-z0-9_-]{43}$/.test(token))reject(401,'SESSION')
 return token
}
export async function readCommand(request:Request,origin:string){
 const h=request.headers
 if(h.get('origin')!==trustedOrigin(origin))reject(403,'ORIGIN')
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(h.get('content-type')??''))reject(415,'FORMAT')
 const key=h.get('idempotency-key')
 if(!key||!/^[a-zA-Z0-9_-]{16,80}$/.test(key))reject(400,'KEY')
 const reader=request.body?.getReader()
 if(!reader)reject(400,'BODY')
 let size=0
 const chunks=[]
 for(;;){
  const {value,done}=await reader.read()
  if(done)break
  size+=value.byteLength
  if(size>16384){await reader.cancel();reject(413,'SIZE')}
  chunks.push(value)
 }
 try{
  const body:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))
  return {key,body}
 }catch{reject(400,'JSON')}
}
