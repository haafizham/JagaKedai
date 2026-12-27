import {readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {Pool} from 'pg'
export type Target = 'test'|'dev'

export function checkedUrl(raw:string|undefined,target:Target,owner=false){
 const user='jk_'+(owner?'migrate':'runtime')+'_'+target
 const fail=()=>{throw Error('Konfigurasi PostgreSQL lokal tidak sah')}
 if(!raw || !['test','dev'].includes(target)) return fail()
 let u: URL
 try {u=new URL(raw)}catch{return fail()}
 if(!/^\d{4,5}$/.test(u.port)||!u.password||u.username!==user||
  raw!==`postgresql://${user}:${u.password}@127.0.0.1:${u.port}/jagakedai_${target}`)return fail()
 return raw
}
export function localConfig(target:Target,owner=false){
 const name=target==='test'?'test':'development'
 const vars=parseEnv(readFileSync((owner?'private/':'')+'.env.'+name+'.local','utf8'))
 const connectionString=checkedUrl(vars.DATABASE_URL,target,owner)
 return {vars,connectionString}
}
export function connectPool(connectionString:string,max=5){
 const pool=new Pool({connectionString,max,connectionTimeoutMillis:5000,idleTimeoutMillis:5000,
   options:'-c search_path=jk,pg_catalog -c statement_timeout=12000 -c lock_timeout=5000'})
 pool.on('error',()=>console.error('Koneksi DB lokal terputus'))
 return pool
}
