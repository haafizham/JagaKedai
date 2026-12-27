import {spawn,spawnSync} from 'node:child_process'
import {parseEnv} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const health=process.argv.includes('--health')
const origin=process.env.JK_TEST_ORIGIN || 'http://127.0.0.1:3100'
assert(/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(origin)&&new URL(origin).origin===origin)
const scope='synthetic-isolated-v1'
const env={...process.env,JK_TEST_ORIGIN:origin,NEXT_TELEMETRY_DISABLED:'1'}
const local=health?{}:parseEnv(fs.readFileSync('.env.test.local','utf8'))
if(!health)assert(/^postgresql:\/\/jk_runtime_test:[a-z0-9]+@127\.0\.0\.1:\d{4,5}\/jagakedai_test$/i.test(local.DATABASE_URL))
const serverEnv={...env,...local,APP_ORIGIN:origin,JK_TEST_ORIGIN:origin,JK_TEST_SCOPE:scope,AI_ENABLED:'false',TELEGRAM_ENABLED:'false'}
function npm(...args){
 const win=process.platform==='win32'
 const run=spawnSync(win?'cmd.exe':'npm',win?['/d','/c','npm.cmd',...args]:args,{stdio:'inherit',env})
 assert.equal(run.status,0)
}
async function probe(){
 return fetch(origin+'/api/health',{redirect:'manual',signal:AbortSignal.timeout(2000)}).catch(()=>null)
}
let server
try{
 assert(!await probe(),'Port digunakan. Pilih port kosong untuk checkout ini.')
 if(!fs.existsSync('.next/BUILD_ID'))npm('run','build')
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',new URL(origin).port],{env:serverEnv,stdio:'inherit'})
 let res
 for(let i=0;i<100 && server.exitCode===null;i++){
   await delay(300)
   res=await probe()
   if(res)break
 }
 assert(server.exitCode===null && res?.status===200 && res.headers.get('x-jk-test-scope')===scope)
 assert.deepEqual(await res.json(),{ready:true})
 assert.equal((await fetch(origin+'/api/health',{method:'POST'})).status,405)
 console.log('GET health 200, POST 405')
 if(!health)npm('--prefix','qa/browser','test')
}finally{if(server?.exitCode===null)server.kill()}
