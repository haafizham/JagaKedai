// Run from a standalone checkout after installing Node 24.x.
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const cwd=fileURLToPath(new URL('../',import.meta.url))
const flags=process.argv.slice(2)
assert(flags.length<=1&&(!flags.length||['--ci','--full'].includes(flags[0])))
assert.equal(process.versions.node.split('.')[0],'24')
function run(exe,...args){
 const win=process.platform==='win32'&&exe==='npm'
 const r=spawnSync(win?'cmd.exe':exe,win?['/d','/c','npm.cmd',...args]:args,{cwd,stdio:'inherit'})
 if(r.error)throw r.error
 if(r.status!==0)process.exit(r.status||1)
}
run(process.execPath,'--test','tests/public.test.mjs')
if(!flags.length){console.log('Pemeriksaan kontrak mandiri selesai. Aplikasi belum diuji.');process.exit(0)}
for(const p of ['package.json','package-lock.json'])assert(fs.existsSync(cwd+p),'Belum ada '+p)
const scripts=JSON.parse(fs.readFileSync(cwd+'package.json')).scripts||{}
const names=['typecheck','lint','test','build']
if(flags.includes('--full'))names.push('test:integration','test:e2e')
for(const name of names)assert(scripts[name],'Belum ada skrip '+name)
run('npm','ci','--no-audit','--no-fund')
if(flags.includes('--full'))run('npm','--prefix','qa/browser','ci','--ignore-scripts','--no-audit','--no-fund')
for(const name of names)run('npm','run',name)
