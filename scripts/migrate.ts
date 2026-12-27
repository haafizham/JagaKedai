import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {localConfig,connectPool,type Target} from '../src/lib/db/config'
import {transaction} from '../src/lib/db/store'

export async function migrate(target:Target){
 const pool=connectPool(localConfig(target,true).connectionString,1)
 const source=readFileSync('src/lib/db/migrations/001.sql','utf8').replaceAll('\r\n','\n')
 const hash=createHash('sha256').update(source).digest('hex')
 try{
  return await transaction(pool,async client=>{
   const {rows:[identity]}=await client.query('select current_database() db,current_user as role')
   if(identity.db!=='jagakedai_'+target || identity.role!=='jk_migrate_'+target)throw Error('Target tidak sah')
   await client.query('select pg_advisory_xact_lock(331001)')
   await client.query('create schema if not exists jk; revoke all on schema jk from public; create table if not exists jk.migrations(version int primary key,digest text not null,applied_at timestamptz default now())')
   const prior=await client.query('select digest from jk.migrations where version=1')
   if(prior.rowCount){
    if(prior.rows[0].digest!==hash)throw Error('Drift migrasi 001')
    return 'unchanged'
   }
   await client.query(source)
   await client.query('insert into jk.migrations(version,digest) values (1,$1)',[hash])
   return 'applied'
  })
 }finally{await pool.end()}
}
