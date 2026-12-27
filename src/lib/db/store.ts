import {drizzle} from 'drizzle-orm/node-postgres'
import {sql} from 'drizzle-orm'
import type {Pool,PoolClient} from 'pg'

export async function transaction<T>(pool:Pool,fn:(client:PoolClient)=>Promise<T>){
 const client=await pool.connect()
 try {
  await client.query('BEGIN')
  const result=await fn(client)
  await client.query('COMMIT')
  return result
 }catch(error){
  await client.query('ROLLBACK')
  throw error
 }finally{client.release()}
}
export async function setStore(client:PoolClient,id:string){
 if(!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))throw Error('ID toko tidak sah')
 await drizzle(client).execute(sql`select set_config('jk.store_id',${id},true)`)
}
export async function resolve(client:PoolClient,digest:string){
 const result=await client.query<{id:string|null}>('select jk.resolve_session($1) as id',[digest])
 return result.rows[0]?.id
}
