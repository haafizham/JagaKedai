import Ajv from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import type {components,operations} from './types'
import spec from '../../../contracts/openapi.json'
import tools from '../../../contracts/tools.schema.json'
import {reject} from '../security/http'
import {checkReport,checkSignals} from '../../../contracts/recovery-rules.mjs'

type Schemas=components['schemas']
type Operation=keyof operations
// The table is a closed authorization list, not a client-supplied identifier.
export const policy={
 health:'PUBLIC',session:'BOOTSTRAP',reset:'OWNER',sample:'OWNER',inventory:'SESSION',document:'SESSION',
 createRun:'OWNER',getRun:'SESSION',advance:'OWNER',answer:'OWNER',cancel:'OWNER',getCheckpoint:'SESSION',
 getPlan:'SESSION',preview:'OWNER',decide:'OWNER',reply:'OWNER',receive:'OWNER',pdf:'SESSION',retry:'OWNER',
 confirm:'OWNER',settings:'OWNER',menus:'SESSION',audit:'SESSION',orders:'SESSION',dashboard:'SESSION',analysis:'SESSION'
} as const satisfies Record<Operation,'PUBLIC'|'SESSION'|'OWNER'|'BOOTSTRAP'>
const ajv=new Ajv({strict:false,ownProperties:true,coerceTypes:false,removeAdditional:false})
addFormats(ajv)
ajv.addSchema({components:spec.components},'jk-api')
export const validTool=ajv.compile(tools)
export function accepts<K extends keyof Schemas>(schema:K,value:unknown):value is Schemas[K]{
 return ajv.validate('jk-api#/components/schemas/'+schema,value)===true
}
type Wire={operationId:string;parameters:{name:string;schema:object}[];responses:Record<string,{content:Record<string,{schema:object}>}>;requestBody?:{content:{'application/json':{schema:object}}}}
export const routes=Object.entries(spec.paths).flatMap(([path,methods])=>Object.entries(methods).map(([method,raw])=>{
 const op=(raw as Wire).operationId as Operation
 if(!Object.hasOwn(policy,op))throw Error('Operasi tidak dikenal')
 const {responses,requestBody,parameters}=raw as Wire
 const response=Object.values(responses)[0]!.content['application/json']?.schema
 const compile=(schema:object)=>ajv.compile({...schema,components:spec.components})
 return {path,method:method.toUpperCase(),op,access:policy[op],
  pattern:new RegExp('^'+path.replace('{id}','([A-Za-z0-9_-]{1,80})')+'$'),
  cursor:parameters.some(p=>p.name==='cursor'),input:requestBody&&compile(requestBody.content['application/json'].schema),
  output:response&&compile(response)}
}))
type Route=typeof routes[number]
export function routeFor(method:string,path:string){
 const matches=routes.filter(r=>r.pattern.test(path))
 if(!matches.length)reject(404,'NOT_FOUND')
 return matches.find(r=>r.method===method)??reject(405,'METHOD')
}
export function validateInput(route:Route,value:unknown){
 if(!route.input?.(value))reject(400,'INPUT')
 const body=value as Record<string,unknown>
 if(route.op==='answer'){
  const groups=['text','selectedRef','narrowScope','recoverySelection'].filter(k=>k in body).length+
   Number(['targets','budgetLimitIdr','exclude'].some(k=>k in body))
  if(groups!==1)reject(422,'ANSWER')
 }
 if(Array.isArray(body.exclude)&&new Set(body.exclude).size!==body.exclude.length)reject(422,'DUPLICATE')
 if(route.op==='createRun'&&accepts('createRunInput',value)&&value.policy){
  const {commitments,flexibility,prepHours}=value.policy
  if(new Set(commitments.map(c=>c.ref)).size!==commitments.length||
    new Set(flexibility.map(f=>f.menu)).size!==flexibility.length)reject(422,'DUPLICATE')
  const totals=new Map<string,number>()
  for(const c of commitments){
   const sum=(totals.get(c.menu)??0)+c.committedPortions
   if(sum>(value.targets?.[c.menu]??0)||prepHours>=c.fulfillmentDeadlineHours)reject(422,'COMMITMENT')
   totals.set(c.menu,sum)
  }
  for(const f of flexibility)if(f.minimumRequiredPortions>(value.targets?.[f.menu]??-1))reject(422,'FLOOR')
 }
}
export function checkNarrow(input:unknown,state:{kind:string;questionId:string;runRev:number;basisRev:number;menu:string;floor:number;ceiling:number}){
 if(!accepts('answerInput',input)||!('narrowScope' in input)||!input.narrowScope)reject(400,'INPUT')
 const n=input.narrowScope
 if(state.kind!=='LIMIT'||input.questionId!==state.questionId||state.runRev!==input.runRev||state.basisRev!==n.basisRev)reject(409,'STALE')
 if(state.menu!==n.menu||n.newFloor<=state.floor||n.newFloor>state.ceiling)reject(422,'SCOPE')
}
export function checkEvidence(value:unknown,sources:ReadonlySet<string>,rev:number){
 if(!accepts('DecisionSignals',value)||value.basisRev!==rev||value.sourceRefs.some(s=>!sources.has(s)))reject(422,'SOURCE')
 const x=value.increment
 if((value.reason==='COMPARABLE')!==!!x || (x&&(x.extraSold>x.gap||x.baseRef===x.higherRef)))reject(422,'BASIS')
}
export function validateResponse(route:Route,value:unknown,proof?:{sources:ReadonlySet<string>;rev:number}){
 if(route.op==='advance'&&Array.isArray(value)&&value.every(e=>accepts('Event',e)))return
 if(!route.output?.(value))reject(503,'INVALID_'+route.op.toUpperCase())
 if(accepts('Run',value)&&value.recovery){
  const report=value.recovery
  checkReport(report)
  if(report.signals||report.status==='READY'){
   if(!proof)reject(503,'NO_SOURCE')
   checkEvidence(report.signals,proof.sources,proof.rev)
   checkSignals(report)
  }
 }
}
