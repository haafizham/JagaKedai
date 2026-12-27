import {checkSignals} from '../contracts/recovery-rules.mjs'
import profile from '../fixtures/recovery.json'
import {expect,test} from 'vitest'
import {routes,accepts,validTool,validateResponse,validateInput,routeFor,checkEvidence,checkNarrow} from '../src/lib/api/boundary'
import type {components} from '../src/lib/api/types'
import contract from '../contracts/openapi.json'
import {endpoints} from '../src/lib/api/routes.generated'
import example from '../contracts/recovery.example.json'
import seed from '../fixtures/scenario.json'
import {Problem} from '../src/lib/security/http'

test('26 operations, no ambient access or aliases',()=>{
 expect(new Set(routes.map(r=>r.op)).size).toBe(26)
 for(const route of routes){
  expect(endpoints[route.op]).toEqual({method:route.method,path:route.path})
  const path=route.path.replace('{id}','abc')
  expect(routeFor(route.method,path).op).toBe(route.op)
  expect(()=>routeFor('DELETE',path)).toThrow(Problem)
  if(route.method!=='GET')expect(()=>validateInput(route,{storeId:'x',actor:'OWNER'})).toThrow()
 }
 expect(()=>routeFor('GET','/api/unknown')).toThrow()
 expect(()=>routeFor('GET','/api/plans/abc%2Fx')).toThrow()
 expect(contract.info.version).toBe('3.3.0')
 expect(validTool({name:'read_business_state',args:{}})).toBe(true)
 for(const name of ['approve','send','receive','grant_access'])expect(validTool({name,args:{}})).toBe(false)
 expect(validTool({name:'read_business_state',args:{storeId:'fake'}})).toBe(false)
})
test('F28, C16, G40 input and owner authority',()=>{
 const input=(op:string,data:object)=>validateInput(routes.find(r=>r.op===op)!,data)
 input('createRun',{mode:'MANUAL',goal:'PURCHASE',stateRev:0})
 input('createRun',example.create)
 input('decide',example.decision)
 for(const patch of [{actor:'MODEL'},{stateRev:-1},{signals:{}},{digest:'x'},{acknowledgements:['A','A']}]){
  expect(()=>input('decide',{...example.decision,...patch})).toThrow()
 }
 const answer={runRev:1,questionId:'q',narrowScope:{basisRev:1,menu:'GKL',newFloor:4}}
 input('answer',answer)
 for(const patch of [{text:'abc'},{targets:{GBJ:1}},{selectedRef:'x'},{recoverySelection:example.answer.recoverySelection}]){
  expect(()=>input('answer',{...answer,...patch})).toThrow()
 }
 const scope={kind:'LIMIT',questionId:'q',runRev:1,basisRev:1,menu:'GKL',floor:0,ceiling:40}
 checkNarrow(answer,scope)
 for(const patch of [{kind:'OTHER'},{runRev:2},{basisRev:2},{menu:'GBJ'},{floor:4},{ceiling:3}]){
  expect(()=>checkNarrow(answer,{...scope,...patch})).toThrow()
 }
 expect(()=>input('createRun',{mode:'AI',stateRev:0,goal:'PURCHASE'})).toThrow()
})
test('TOOL provenance and stripped wire data',()=>{
 const event={kind:'TOOL',seq:1,runId:'r',actor:'MODEL',tool:'read_business_state',basisRev:2,stepRef:'step',observationRef:'obs',reasonCode:'CHECK',elapsedMs:5,label:'Baca'}
 expect(accepts('Event',event)).toBe(true)
 for(const key of ['actor','tool','basisRev','stepRef','observationRef','reasonCode','elapsedMs']){
  expect(accepts('Event',{...event,[key]:undefined})).toBe(false)
 }
 expect(accepts('Event',{...event,args:{}})).toBe(false)
 expect(accepts('Event',{...event,tool:'approve'})).toBe(false)
 expect(accepts('Event',{kind:'STATE',seq:1,runId:'r',actor:'SYSTEM',label:'Validasi'})).toBe(true)
})
test('G37 crossover for all counts, ties, missing basis and invalid mix',()=>{
 const base={optionRef:'a',basisRev:12,status:'WITHIN_LIMIT',priority:'KEEP_PORTIONS',portions:{GBJ:80,GKL:25,NKC:40,PGO:60,GSI:30},total:235,amount:3385100,add:0,committed:80,proposedLimitIdr:3400000,fullIdr:688277}
 const higher={...base,optionRef:'b',status:'PREVIEW_ONLY',portions:{...base.portions,GKL:32},total:242,amount:3401600,add:1600,proposedLimitIdr:3401600}
 function verify(extraSold:number,fullDeltaIdr:number,minimumToBeat:number|null,netIdr=20784,portions=higher.portions){
  const increment={baseRef:'a',higherRef:'b',gap:7,menu:'GKL',netIdr,fullDeltaIdr,extraSold,minimumToBeat,deltaIdr:fullDeltaIdr-(7-extraSold)*netIdr}
  const signals={basisRev:12,reason:'COMPARABLE',sourceRefs:['s'],increment,cashStep:null}
  checkEvidence(signals,new Set(['s']),12)
  return checkSignals({...profile,basisRev:12,status:'READY',exhaustive:true,evaluated:41,
    options:[base,{...higher,portions,fullIdr:base.fullIdr+fullDeltaIdr}],signals})
 }
 for(let count=0;count<=7;count++)expect(verify(count,26151,6)).toBe(true)
 expect(verify(6,20784,7)).toBe(true)
 expect(verify(7,0,null)).toBe(true)
 expect(()=>verify(6,20784,6)).toThrow()
 expect(()=>verify(5,26151,6,0)).toThrow()
 expect(()=>verify(5,26151,6,20784,{...higher.portions,GKL:31,NKC:41})).toThrow()
})
test('G37 source, basis and comparison conditions',()=>{
 const source=new Set(['s'])
 const signals={basisRev:1,sourceRefs:['s'],reason:'NO_PAIR',increment:null,cashStep:null}
 checkEvidence(signals,source,1)
 for(const patch of [{basisRev:2},{sourceRefs:[]},{sourceRefs:['untrusted']},{reason:'COMPARABLE'},{owner:true}]){
  expect(()=>checkEvidence({...signals,...patch},source,1)).toThrow()
 }
 const x={baseRef:'a',higherRef:'b',menu:'GKL',gap:7,netIdr:20784,fullDeltaIdr:26151,minimumToBeat:6,extraSold:5,deltaIdr:-15417}
 const pair={...signals,reason:'COMPARABLE',increment:x}
 checkEvidence(pair,source,1)
 expect(()=>checkEvidence({...pair,increment:{...x,extraSold:8}},source,1)).toThrow()
 expect(()=>checkEvidence({...pair,reason:'NO_BASIS'},source,1)).toThrow()
})
test('seven DTO projections with foreign fields rejected',()=>{
 const samples:Record<string,object>={
  dashboard:{kind:'TASK',priority:1,status:'READY',mode:'MANUAL',reason:'Uji',freeIdr:0},
  inventory:{ingredient:'AYM',unit:'g',stock:1,inbound:0,safetyStock:0,need:0,shortage:0,offers:[],recipes:[]},
  document:{...seed.priceDocument[0],documentRev:1,digest:'1'.repeat(64),mode:'MANUAL',validation:'MATCH'},
  menus:{menu:'GBJ',platform:'GOFOOD',priceIdr:29000,promoIdr:0,commissionIdr:0,feeTaxIdr:0,fixedFeeIdr:0,netIdr:29000,hppIdr:null,marginIdr:null,marginBps:null,basis:'CATALOG',basisRev:0,status:'NO_BASIS',optionRefs:[]},
  orders:{id:'po1',poRev:1,supplier:'SUP-TANI',lines:[{supplier:'SUP-TANI',ingredient:'CBR',packs:1,packSize:1000,packPriceIdr:1,costIdr:1,allocatedShippingIdr:0}],shippingIdr:0,totalIdr:1,etaHours:1,status:'SENT',notifications:[],actions:[]},
  audit:{at:'2026-12-27T00:00:00Z',actor:'OWNER',kind:'TEST',resourceRef:'r',before:'awal',after:'akhir',cashDeltaIdr:0},
  analysis:{kind:'RISK',label:'Uji',basisRev:0,metrics:[{code:'EXTRA_SOLD',unit:'porsi',value:5}],sourceRefs:['s'],assumptions:[],warnings:[]}
 }
 for(const [op,row] of Object.entries(samples)){
  const route=routes.find(r=>r.op===op)!
  validateResponse(route,{stateRev:0,items:[row]})
  expect(()=>validateResponse(route,{stateRev:0,items:[{...row,store_id:'foreign'}]})).toThrow()
 }
 const health:components['schemas']['sessionInput']={}
 expect(accepts('sessionInput',health)).toBe(true)
})
