import assert from 'node:assert/strict'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import type {PoolClient} from 'pg'
import {localConfig,connectPool} from '../src/lib/db/config'
import {transaction,setStore,resolve} from '../src/lib/db/store'
import {migrate} from '../scripts/migrate'
import {quota} from '../src/lib/application/session'
import {manual} from './manual'
import {orders} from './orders'
import {simulation} from './simulation'

const digest=()=>createHash('sha256').update(randomBytes(32)).digest('hex')
const a=randomUUID(),b=randomUUID(),da=digest(),db=digest()
async function create(c:PoolClient,id:string,hash:string){
 await setStore(c,id)
 await c.query("insert into stores(id,cash,reserve,settings) values ($1,100,10,'{}')",[id])
 await c.query("insert into sessions(store_id,token_digest,epoch,expires_at) values($1,$2,1,now()+interval '1 hour')",[id,hash])
 await c.query("insert into audit_logs(store_id,actor,kind,state_rev,reason) values($1,'SYSTEM','TEST',0,'synthetic')",[id])
}
async function suite(){
 const test=localConfig('test'),dev=localConfig('dev')
 assert(test.vars.RATE_LIMIT_SALT && test.vars.RATE_LIMIT_SALT!==dev.vars.RATE_LIMIT_SALT)
 console.log('001',await migrate('test'))
 assert.equal(await migrate('test'),'unchanged')
 const pool=connectPool(test.connectionString,2)
 const owner=connectPool(localConfig('test',true).connectionString,1)
 const subject=digest()
 const ids:string[]=[]
 try{
  for(const [target,raw] of [['dev',dev.connectionString],['test',test.connectionString]] as const){
   const other=connectPool(raw.replace('jagakedai_'+target,target==='test'?'jagakedai_dev':'jagakedai_test'))
   try{await assert.rejects(other.query('select 1'),{code:'42501'})}finally{await other.end()}
  }
  const development=connectPool(dev.connectionString,1)
  try {
   const info=await development.query("select current_database() db,current_user as role, to_regclass('jk.stores') is not null as migrated")
   assert.deepEqual(info.rows,[{db:'jagakedai_dev',role:'jk_runtime_dev',migrated:true}])
  }finally{await development.end()}
  const role=await pool.query("select current_database() db,current_user as role,rolsuper,rolbypassrls from pg_roles where rolname=current_user")
  assert.deepEqual(role.rows,[{db:'jagakedai_test',role:'jk_runtime_test',rolsuper:false,rolbypassrls:false}])
  const tables=await pool.query("select relname from pg_class where relnamespace='jk'::regnamespace and relkind='r' and relrowsecurity and relowner<>current_user::regrole")
  assert(tables.rowCount!>=30)
  const attempts=await Promise.allSettled([1,2].map(()=>transaction(pool,c=>quota(c,'test',subject,1))))
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1)
  assert(attempts.some(r=>r.status==='rejected'&&r.reason.status===429))
  console.log('PASS C18 two transactions, one quota slot')
  await Promise.all([transaction(pool,c=>create(c,a,da)),transaction(pool,c=>create(c,b,db))])
  await assert.rejects(transaction(pool,async c=>{
    await setStore(c,b)
    await c.query("insert into recipe_items(store_id,menu_id,ingredient_id,qty) values($1,$2,$3,1)",[b,randomUUID(),randomUUID()])
  }),{code:'23503'})
  await assert.rejects(transaction(pool,async c=>{
    await setStore(c,a)
    await c.query("update stores set cash=90 where id=$1",[a])
    throw Error('rollback-test')
  }),/rollback-test/)
  const client=await pool.connect()
  try{
   for(const [own,foreign,d] of [[a,b,da],[b,a,db],[a,b,da]] as const){
    await client.query('begin')
    assert.equal((await client.query('select * from stores')).rowCount,0)
    assert.equal(await resolve(client,d),own)
    await setStore(client,own)
    assert.equal((await client.query('select * from sessions')).rowCount,1)
    assert.equal((await client.query('select cash::int from stores')).rows[0].cash,100)
    assert.equal((await client.query('update stores set cash=0 where id=$1',[foreign])).rowCount,0)
    assert.equal((await client.query('select * from sessions where store_id=$1',[foreign])).rowCount,0)
    await client.query('rollback')
   }
  }finally{client.release()}
  for(const [own,foreign] of [[a,b],[b,a]] as const){
   await assert.rejects(transaction(pool,async c=>{
    await setStore(c,own)
    await c.query("insert into cycles(store_id,target,operating) values ($1,'{}',0)",[foreign])
   }),{code:'42501'})
  }
  await assert.rejects(transaction(pool,async c=>{
   await setStore(c,a)
   await c.query("update audit_logs set reason='changed'")
  }),{code:'42501'})
  await transaction(pool,async c=>{
   await setStore(c,a)
   const cycle=randomUUID(),policy=randomUUID(),menu=randomUUID()
   await c.query("insert into cycles(id,store_id,target,operating) values($1,$2,'{}',275000)",[cycle,a])
   await c.query("insert into menu_items(id,store_id,sku,name,bundle) values($1,$2,'GBJ','Jumbo',false)",[menu,a])
   await c.query("insert into cycle_policies(id,store_id,cycle_id,priority,original_target,current_target,budget,preview_allowed,prep_hours) values($1,$2,$3,'KEEP_PORTIONS','{}','{}',3400000,false,2)",[policy,a,cycle])
   await c.query("insert into customer_commitments(store_id,policy_id,ref,menu_id,qty,status,deadline_hours,net_per_unit) values($1,$2,'a',$3,50,'PREPAID',15,23000),($1,$2,'b',$3,30,'CONFIRMED',16,23000)",[a,policy,menu])
   await c.query('insert into menu_floors(store_id,policy_id,menu_id,qty) values($1,$2,$3,70)',[a,policy,menu])
   const {rows}=await c.query(`select greatest(sum(c.qty),max(f.qty))::int as minimum,min(deadline_hours-prep_hours) as hours
    from customer_commitments c join cycle_policies p on (p.store_id,p.id)=(c.store_id,c.policy_id)
    join menu_floors f on (f.store_id,f.policy_id,f.menu_id)=(c.store_id,c.policy_id,c.menu_id) where c.policy_id=$1 group by c.menu_id`,[policy])
   assert.deepEqual(rows,[{minimum:80,hours:13}])
   const plan=await c.query('explain select * from customer_commitments where policy_id=$1',[policy])
   assert(plan.rows.length)
  })
  await assert.rejects(transaction(pool,async c=>{
   await setStore(c,a)
   await c.query("insert into cycles(store_id,target,operating) values ($1,'{}',0)",[a])
  }),{code:'23505'})
  console.log('PASS C17 RLS, pool reuse, dual sessions, denied cross-db, append-only audit, F29 80/13, rollback',tables.rowCount)
  await manual(pool,owner,ids)
  await orders(pool,owner,ids)
  await simulation(pool,owner,ids)
 }finally{
  await pool.end()
  await owner.query("delete from rate_limits where kind='test' and subject=$1",[subject])
  try{await owner.query('delete from jk.stores where id=any($1::uuid[])',[[a,b,...ids]])}finally{await owner.end()}
 }
}
suite().catch(error=>{
 console.error('FAIL integration',error.code??error.name,error.position??'',error.stack?.match(/[\w-]+\.ts:\d+/g)?.slice(0,6))
 process.exitCode=1
})
