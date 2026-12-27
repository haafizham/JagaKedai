const {defineConfig}=require('@playwright/test')
const path=require('node:path')
const crypto=require('node:crypto')
const origin=process.env.JK_TEST_ORIGIN||'http://127.0.0.1:3100'
if(!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(origin)||new URL(origin).origin!==origin)
  throw Error('Only an explicit local IPv4 test origin is permitted')
const run=process.env.JK_REPORT_ID??(process.env.JK_REPORT_ID=Date.now()+'-'+crypto.randomBytes(3).toString('hex'))
if(!/^\d{13}-[0-9a-f]{6}$/.test(run))throw Error('Bad report ID')
const dir=path.resolve(__dirname,'../../artifacts/browser',run)
if(!process.env.TEST_WORKER_INDEX)console.log('Evidence:',dir)
function project(name,width,height){
  const executablePath=process.env['JK_'+name.toUpperCase()+'_PATH']
  if(executablePath&&!path.isAbsolute(executablePath))throw Error('Browser path must be absolute')
  return {name,use:{browserName:name,viewport:{width,height},launchOptions:executablePath?{executablePath}:{}}}
}
module.exports=defineConfig({
 testDir:'./tests',testMatch:'**/*.spec.cjs',fullyParallel:false,workers:2,retries:0,
 forbidOnly:true,timeout:60000,expect:{timeout:7000,toHaveScreenshot:{animations:'disabled',maxDiffPixelRatio:0.001}},
 outputDir:path.join(dir,'results'),reporter:[['list'],['json',{outputFile:path.join(dir,'report.json')}]],
 snapshotPathTemplate:'{testDir}/../baselines/{platform}/{projectName}/{testFileName}/{arg}{ext}',
 updateSnapshots:'none',
 use:{baseURL:origin,locale:'id-ID',timezoneId:'Asia/Jakarta',deviceScaleFactor:1,reducedMotion:'reduce',
  screenshot:'only-on-failure',trace:'retain-on-failure',serviceWorkers:'block',acceptDownloads:true},
 projects:[project('chromium',390,844),project('firefox',1440,960)]
})
