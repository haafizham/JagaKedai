import {randomBytes,randomUUID,createHash,createHmac} from 'node:crypto'
import type {Pool,PoolClient} from 'pg'
import {setStore,transaction,resolve} from '../db/store'
import {seedStore} from '../db/seed'
import {context,hash as canonical,invalidate} from './state'
import {stock} from './world'
import {business} from './manual'
import {decide} from './orders'
import type {S} from './state'
import {reject} from '../security/http'

export const digest=(value:string)=>createHash('sha256').update(value).digest('hex')
export type Command={op:string;body?:object;token?:string;key?:string;id?:string;rev?:number;mode?:string;resourceRev?:number;digest?:string}
type Result={data:object;token?:string;conflict?:string;proof?:{sources:Set<string>;rev:number}}

async function issue(c:PoolClient,key:string,reset:boolean):Promise<Result>{
 const store=randomUUID(),token=randomBytes(32).toString('base64url')
 await seedStore(c,store)
 await c.query(`insert into sessions(store_id,token_digest,nonce_digest,epoch,expires_at)
   values ($1,$2,$3,1,now()+interval '72 hours')`,[store,digest(token),digest(key)])
 return {token,data:reset?{resourceId:randomUUID(),status:'RESET',stateRev:0}:{stateRev:0,aiAvailable:false}}
}
export async function quota(c:PoolClient,kind:string,subject:string,limit:number){
 const r=await c.query(`insert into rate_limits(bucket,subject,kind,used)
 values(floor(extract(epoch from now())/3600),$1,$2,1)
 on conflict(bucket,subject,kind) do update set used=rate_limits.used+1 where rate_limits.used<$3 returning used`,[subject,kind,limit])
 if(!r.rowCount)reject(429,'LIMIT')
}
export async function execute(pool:Pool,salt:string,cmd:Command,validate:(data:object,proof?:Result['proof'])=>void):Promise<Result>{
 if(salt.length<32)reject(503,'CONFIG')
 for(let attempt=0;;attempt++)try{
 const result=await transaction(pool,async c=>{
  const result=await dispatch(c,salt,cmd)
  if(!result.conflict)validate(result.data,result.proof)
  return result
 })
 if(result.conflict)reject(409,result.conflict)
 return result
 }catch(error){
  if(error instanceof RangeError)reject(422,'RULE')
  const e=error as {code?:string}
  if(attempt<2&&(e.code==='40001'||e.code==='40P01'))continue
  if(e.code==='23505')reject(409,'KEY_REUSED')
  throw error
 }
}

async function dispatch(c:PoolClient,salt:string,cmd:Command):Promise<Result>{
  const token=cmd.token
  if(!token){
   if(cmd.op!=='session'||!cmd.key)reject(401,'SESSION')
   // Local deployment only. Never trust client-supplied forwarded IPs.
   const bucket=createHmac('sha256',salt).update('loopback').digest('hex')
   await quota(c,'sandbox',bucket,20)
   return issue(c,cmd.key,false)
  }
  const hash=digest(token)
  const store=await resolve(c,hash)
  if(!store)reject(401,'SESSION')
  await setStore(c,store)
  const locked=await c.query('select state_rev from stores where id=$1 for update',[store])
  if(!locked.rowCount||await resolve(c,hash)!==store)reject(401,'SESSION')
  const stateRev:number=locked.rows[0].state_rev
  const t=context(c,store,stateRev)
  const remembered=cmd.key&&!['session','reset'].includes(cmd.op)
  const input=canonical([cmd.id,cmd.body])
  if(remembered){
   const prior=await t.one('select input_hash,response from request_keys where store_id=$1 and command=$2 and key_digest=$3',cmd.op,digest(cmd.key!))
   if(prior){
    if(prior.input_hash!==input)reject(409,'KEY_REUSED')
    return verified(t,prior.response)
   }
  }
  if(cmd.key)await quota(c,'mutation',createHmac('sha256',salt).update(hash).digest('hex'),120)
  if(cmd.op==='session')return {data:{stateRev,aiAvailable:false}}
  await t.q('select id from cycles where store_id=$1 and active for update')
  await t.q('select id from cycle_policies where store_id=$1 order by id for update')
  await t.q('select id from agent_runs where store_id=$1 order by id for update')
  await t.q('select id from checkpoints where store_id=$1 order by id for update')
  await t.q('select id from purchase_orders where store_id=$1 order by id for update')
  if(cmd.key){
   await t.q('select id from ingredients where store_id=$1 order by sku for update')
   await t.q('select id from catalog_items where store_id=$1 order by ingredient_id,supplier_id for update')
   await t.q('select id from notification_jobs where store_id=$1 order by id for update')
  }
  if(cmd.op==='getCheckpoint'||cmd.op==='getRun'){
   const expired=await t.q("select id from checkpoints where store_id=$1 and status='PENDING' and expires_at<=clock_timestamp()")
   for(const row of expired.rows)await invalidate(t,'EXPIRED',row.id)
  }
  if(cmd.id&&cmd.op!=='document'){
   const tables:Record<string,string>={
    getRun:'agent_runs',answer:'agent_runs',advance:'agent_runs',cancel:'agent_runs',
    decide:'checkpoints',preview:'checkpoints',getCheckpoint:'checkpoints',
    retry:'notification_jobs',getPlan:'plans',analysis:'plans',confirm:'price_documents',
    reply:'purchase_orders',receive:'purchase_orders',pdf:'purchase_orders'
   }
   const table=tables[cmd.op]
   if(!table||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(cmd.id))reject(404,'NOT_FOUND')
   const checkpoint=cmd.op==='decide'||cmd.op==='preview'
   const projection=checkpoint?'rev,digest,basis_rev,status,expires_at<=clock_timestamp() expired':cmd.op==='confirm'?'rev,digest':'rev'
   const resource=await c.query('select '+projection+' from '+table+' where store_id=$1 and id=$2',[store,cmd.id])
   if(!resource.rowCount)reject(404,'NOT_FOUND')
   const row=resource.rows[0]
   if(checkpoint&&row.status==='PENDING'&&(row.expired||row.basis_rev!==stateRev)){
    await invalidate(t,'EXPIRED',cmd.id)
    return {data:{},conflict:'STALE'}
   }
   if(cmd.resourceRev!==undefined&&cmd.resourceRev!==row.rev)reject(409,'STALE')
   if((checkpoint||cmd.op==='confirm')&&cmd.digest!==row.digest)reject(409,'STALE')
   if(checkpoint&&(row.expired||row.status!=='PENDING'||row.basis_rev!==stateRev))reject(409,'STALE')
  }
  if(cmd.rev!==undefined&&cmd.rev!==stateRev)reject(409,'STALE')
  if(cmd.mode==='AI')reject(503,'AI_OFF')
  if(cmd.op==='reset'){
   if(cmd.rev!==stateRev||!cmd.key)reject(409,'STALE')
   const busy=await c.query("select id from notification_jobs where store_id=$1 and status in ('SENDING','UNKNOWN') for update",[store])
   if(busy.rowCount)reject(409,'DELIVERY_PENDING')
   await c.query("update notification_jobs set status='VOID',rev=rev+1 where store_id=$1 and status='PENDING'",[store])
   await c.query("update agent_runs set status='CANCELLED',lease_epoch=lease_epoch+1,lease_until=null,cancel_at=now() where store_id=$1 and status in ('RUNNING','QUEUED','AWAITING_INPUT','AWAITING_APPROVAL')",[store])
   await c.query("update checkpoints set status='CANCELLED' where store_id=$1 and status='PENDING'",[store])
   await c.query('update stores set epoch=epoch+1,state_rev=state_rev+1 where id=$1',[store])
   await c.query('update sessions set revoked_at=now() where store_id=$1',[store])
   await c.query("insert into audit_logs(store_id,actor,kind,state_rev,reason) values($1,'OWNER','RESET',$2,'CONFIRMED')",[store,stateRev+1])
   return issue(c,cmd.key,true)
  }
  if(cmd.op==='inventory')return {data:await stock(t,c)}
  if(cmd.op==='sample'||cmd.op==='document'){
   const res=await c.query('select id,rev,digest,snapshot from price_documents where store_id=$1 and version=1',[store])
   const doc=res.rows[0]
   if(!doc||(cmd.op==='document'&&doc.id!==cmd.id))reject(404,'NOT_FOUND')
   if(cmd.op==='sample')return {data:{stateRev,resourceId:doc.id,status:'SAMPLE'}}
   const items=doc.snapshot.map((line:object)=>({...line,documentRev:doc.rev,digest:doc.digest,mode:'MANUAL',validation:'MATCH'}))
   return {data:{stateRev,items}}
  }
  const data=cmd.op==='decide'?await decide(t,cmd.id!,cmd.body as S['decideInput'],hash):await business(t,cmd)
  if('conflict' in data)return {data:{},conflict:'STALE'}
  if(remembered)await t.q('insert into request_keys(store_id,command,key_digest,input_hash,response) values($1,$2,$3,$4,$5)',cmd.op,digest(cmd.key!),input,JSON.stringify(data))
  return verified(t,data)
}
async function verified(t:ReturnType<typeof context>,data:object):Promise<Result>{
 const report=(data as S['Run']).recovery
 if(!report)return {data}
 const sources=await t.q('select id from catalog_versions where store_id=$1 union select id from source_events where store_id=$1')
 return {data,proof:{sources:new Set(sources.rows.map(a=>a.id)),rev:report.basisRev}}
}
