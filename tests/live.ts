// Test against a running synthetic production build on loopback only.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {connectPool,localConfig} from '../src/lib/db/config'
import seed from '../fixtures/scenario.json'
import {digest} from '../src/lib/application/session'

const {vars}=localConfig('test')
const base=vars.APP_ORIGIN!
assert(/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(base)&&base===vars.JK_TEST_ORIGIN)
const owner=connectPool(localConfig('test',true).connectionString,1)
const ids=new Set<string>()
const url=(path:string)=>base+'/api/'+path
async function snapshot(){
 const {rows}=await owner.query(`select
  (select count(*) from stores) stores,(select count(*) from sessions) sessions,
  (select count(*) from audit_logs) audit,(select count(*) from price_documents) docs,
  (select sum(state_rev+epoch) from stores) rev,(select sum(used) from rate_limits) used`)
 return rows
}
async function post(path:string,data:object,cookie='',origin:string|null=base,key:string=randomUUID()){
 const r=await fetch(url(path),{method:'POST',redirect:'error',body:JSON.stringify(data),headers:{'Content-Type':'application/json','Idempotency-Key':key,...(origin===null?{}:{Origin:origin}),...(cookie?{cookie}:{})}})
 const header=r.headers.get('set-cookie')
 if(header)assert(header.includes('HttpOnly')&&header.includes('SameSite=Lax')&&header.includes('Path=/'))
 return {status:r.status,cookie:header?.split(';')[0]??'',body:await r.json()}
}
async function inspect(cookie:string){
 const hash=digest(cookie.slice('jk_session='.length))
 const {rows}=await owner.query('select store_id id from sessions where token_digest=$1',[hash])
 assert(rows.length===1)
 ids.add(rows[0].id)
 return rows[0].id
}
async function run(){
 const health=await fetch(url('health'))
 assert(health.headers.get('x-jk-test-scope')==='synthetic-isolated-v1')
 const [a,b]=await Promise.all([post('session',{}),post('session',{})])
 assert(a.status===200&&b.status===200&&!!a.cookie&&a.cookie!==b.cookie)
 const first=await inspect(a.cookie),second=await inspect(b.cookie)
 assert(first!==second)
 assert((await post('session',{},a.cookie)).cookie==='')
 const before=await snapshot()
 for(const origin of [null,'null','',base+'/',base+', '+base,base.replace('127.0.0.1','localhost'),base.replace('http','https'),base+'1']){
  for(const [path,input,cookie] of [['session',{},''],['demo/reset',{confirm:true,stateRev:0},a.cookie]] as const){
   const bad=await post(path,input,cookie,origin)
   assert(bad.status===403&&!bad.cookie&&bad.body.code==='ORIGIN')
  }
 }
 for(const data of [{confirm:true,stateRev:9},{confirm:false,stateRev:0},{confirm:true,stateRev:0,storeId:first}]){
  const r=await post('demo/reset',data,a.cookie)
  assert([400,409].includes(r.status)&&!r.cookie)
 }
 const upload=await post('price-documents/sample',{mode:'MANUAL',url:'https://example.invalid'},a.cookie)
 assert.equal(upload.status,400)
 assert.deepEqual(await snapshot(),before)
 const get=(p:string,cookie:string)=>fetch(url(p),{headers:{cookie}})
 const inv=await (await get('inventory',a.cookie)).json()
 assert.equal(inv.items.length,12)
 const sample=await post('price-documents/sample',{mode:'MANUAL'},a.cookie)
 const p='price-documents/'+sample.body.resourceId
 assert.equal((await get(p,b.cookie)).status,404)
 const doc=await (await get(p,a.cookie)).json()
 assert.equal(doc.items.length,4)
 for(const [i,line] of seed.priceDocument.entries()){
  for(const [k,v] of Object.entries(line))assert.equal(doc.items[i][k],v)
 }
 assert.deepEqual((await (await get('inventory',a.cookie)).json()),inv)
 const cycle=await owner.query("select id from cycles where store_id=$1",[first])
 const run=await owner.query("insert into agent_runs(store_id,cycle_id,mode,goal,status,rev) values($1,$2,'MANUAL','PURCHASE','QUEUED',2) returning id",[first,cycle.rows[0].id])
 const cancel='runs/'+run.rows[0].id+'/cancel'
 const unchanged=await snapshot()
 const purchase={mode:'MANUAL',goal:'PURCHASE',stateRev:0}
 const confirm={stateRev:0,digest:doc.items[0].digest,documentRev:doc.items[0].documentRev}
 for(const [path,data,cookie,status] of [
  [cancel,{runRev:1},a.cookie,409],[cancel,{runRev:2},b.cookie,404],
  ['runs',purchase,'',401],['runs',{...purchase,mode:'AI',aiConsent:true},a.cookie,503],['runs',{...purchase,stateRev:3},a.cookie,409],
  ['runs',{...purchase,actor:'OWNER'},a.cookie,400],['runs',{...purchase,text:'x'.repeat(16385)},a.cookie,413],
  [p+'/confirm',confirm,b.cookie,404],
  [p+'/confirm',{...confirm,documentRev:99},a.cookie,409],[p+'/confirm',{...confirm,digest:'0'.repeat(64)},a.cookie,409]
 ] as const){
  const r=await post(path,data,cookie)
  assert.equal(r.status,status)
  assert(!r.cookie&&!r.body.stack)
 }
 for(const [headers,status] of [
  [{authorization:'invalid'},403],[{cookie:a.cookie+'; '+b.cookie},403],
  [{'Content-Type':'text/plain'},415],[{'Idempotency-Key':randomUUID()+','+randomUUID()},400]
 ] as const){
  const r=await fetch(url('session'),{method:'POST',headers:{cookie:a.cookie,Origin:base,'Content-Type':'application/json','Idempotency-Key':randomUUID(),...headers},body:'{}'})
  assert.equal(r.status,status)
  assert(!r.headers.has('set-cookie'))
 }
 for(const path of ['plans/'+sample.body.resourceId+'/analysis','purchase-orders/'+sample.body.resourceId+'/pdf','runs/'+sample.body.resourceId]){
  assert.equal((await get(path,b.cookie)).status,404)
 }
 assert.deepEqual(await snapshot(),unchanged)
 console.log('PASS C16 C17 C18: guarded 400/401/403/404/409/413/415/503, unchanged DB')
 const old=await owner.query('select count(*)::int n from channel_listings where store_id=$1',[first])
 assert.equal(old.rows[0].n,24)
 assert.equal((await post(cancel,{runRev:2},a.cookie)).body.status,'CANCELLED')
 assert.equal((await post('runs',purchase,a.cookie)).body.status,'QUEUED')
 assert.equal((await post(p+'/confirm',confirm,a.cookie)).body.status,'CONFIRMED')
 const attempts=await Promise.all([1,2].map(()=>post('demo/reset',{confirm:true,stateRev:1},a.cookie)))
 assert.deepEqual(attempts.map(x=>x.status).sort(),[200,401])
 const rotated=attempts.find(x=>x.status===200)!
 assert(rotated.cookie&&rotated.cookie!==a.cookie)
 assert(await inspect(rotated.cookie)!==first)
 assert.equal((await get('inventory',a.cookie)).status,401)
 assert.equal((await get('inventory',b.cookie)).status,200)
 assert.equal((await get(p,rotated.cookie)).status,404)
 await owner.query("update sessions set expires_at=now()-interval '1 second' where store_id=$1",[second])
 assert.equal((await get('inventory',b.cookie)).status,401)
 assert.equal((await get('inventory',rotated.cookie)).status,200)
 console.log('PASS live: reused, denied origins with DB snapshot, seed, prices untouched, cross-store 404, concurrent rotation, revocation, expiry')
}
run().catch(e=>{
 console.error('Live failure',e.code??e.name,e.stack?.match(/live.ts:\d+/)?.[0])
 process.exitCode=1
}).finally(async()=>{
 try{await owner.query('delete from stores where id=any($1::uuid[])',[[...ids]])}finally{await owner.end()}
})
