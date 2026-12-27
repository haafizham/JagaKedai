import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {checkReport,checkReview,checkApproval} from '../contracts/recovery-rules.mjs'
const json=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url)))
const profile=json('fixtures/recovery.json')
const {decision,answer}=json('contracts/recovery.example.json')
const within={optionRef:'r235',basisRev:12,status:'WITHIN_LIMIT',priority:'KEEP_PORTIONS',portions:{GBJ:80,GKL:25,NKC:40,PGO:60,GSI:30},total:235,amount:3385100,add:0,committed:80,proposedLimitIdr:3400000}
const preview={...within,optionRef:'r242',status:'PREVIEW_ONLY',portions:{...within.portions,GKL:32},total:242,amount:3401600,add:1600,proposedLimitIdr:3401600}
const report={...profile,basisRev:12,status:'READY',exhaustive:true,evaluated:41,options:[within,preview]}
const cp={plan:{recoveryChoice:preview},digest:decision.digest,status:'PENDING',requiredAcks:decision.acknowledgements}
test('Kontrak dan data masukan dapat dibaca dari satu paket',()=>{
 const ops=Object.values(json('contracts/openapi.json').paths).flatMap(x=>Object.values(x).map(op=>op.operationId))
 assert.equal(new Set(ops).size,26)
 assert.equal(json('contracts/tools.schema.json').oneOf.length,14)
 assert.ok(json('fixtures/scenario.json').version)
 assert.ok(json('contracts/scenario.schema.json').type)
})
test('Batas dan tambahan belanja berbeda',()=>{
 assert.ok(checkReport(report))
 assert.equal(preview.amount-within.amount,16500)
 assert.equal(preview.add,1600)
 assert.deepEqual(checkReview(report,answer.recoverySelection,12),{optionRef:'r242',reviewOnly:true})
})
test('Laporan yang tidak dapat dipakai tidak membuka pilihan',()=>{
 for(const changes of [{options:[]},{options:[preview]},{status:'SEARCH_LIMIT',exhaustive:false},{status:'PREVIEW_ONLY'},{policy:{...profile.policy,allowBudgetPreview:false}},{options:[within,within]}])
   assert.throws(()=>checkReport({...report,...changes}))
 for(const changes of [{basisRev:11},{add:16500},{proposedLimitIdr:3401599},{total:241},{committed:0},{portions:{...preview.portions,GBJ:79,GKL:33}}])
   assert.throws(()=>checkReport({...report,options:[within,{...preview,...changes}]}))
})
test('Revisi lama, izin nominal dan keputusan terpisah',()=>{
 assert.throws(()=>checkReview(report,answer.recoverySelection,13))
 assert.throws(()=>checkReview(report,{...answer.recoverySelection,acceptLimitForReviewIdr:3400000},12))
 assert.ok(checkApproval(cp,decision,12))
 for(const changes of [{digest:'c'.repeat(64)},{stateRev:10},{decision:'REJECT'},{acknowledgements:[]},{acknowledgements:['RAISE_LIMIT','RAISE_LIMIT','MARGIN_RISK']}])
   assert.throws(()=>checkApproval(cp,{...decision,...changes},12))
 assert.throws(()=>checkApproval({...cp,status:'CANCELLED'},decision,12))
 assert.throws(()=>checkApproval({...cp,requiredAcks:[]},{...decision,acknowledgements:[]},12))
})
import {checkSignals} from '../contracts/recovery-rules.mjs'
test('G37 ambang penjualan agar unggul dan selisih kas terpisah',()=>{
 const r={...report,options:[{...within,fullIdr:688277},{...preview,fullIdr:714428}],signals:{
   basisRev:12,sourceRefs:['oil'],reason:'COMPARABLE',cashStep:{baseRef:'r235',lowerTotal:234,releasedIdr:70400,fullLostIdr:1751},
   increment:{baseRef:'r235',higherRef:'r242',gap:7,menu:'GKL',netIdr:20784,fullDeltaIdr:26151,minimumToBeat:6,extraSold:5,deltaIdr:-15417}}}
 assert.ok(checkSignals(r))
 for(const patch of [{minimumToBeat:5},{minimumToBeat:null},{deltaIdr:15417},{menu:'GBJ'},{extraSold:8},{higherRef:'x'}])
  assert.throws(()=>checkSignals({...r,signals:{...r.signals,increment:{...r.signals.increment,...patch}}}))
 assert.throws(()=>checkSignals({...r,signals:{...r.signals,basisRev:11}}))
})
