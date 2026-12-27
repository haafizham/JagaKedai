import openapiTS,{astToString} from 'openapi-typescript'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r\n','\n')
const o=JSON.parse(read('contracts/openapi.json'))
assert.equal(o.info.version,'3.3.0')
const routes=Object.entries(o.paths).flatMap(([path,verbs])=>Object.entries(verbs).map(([method,x])=>
 [x.operationId,{path,method:method.toUpperCase()}]))
assert.equal(routes.length,26)
assert.equal(new Set(routes.map(([id])=>id)).size,26)
const check=(file,data)=>{
 if(process.argv[2]==='--generate')fs.writeFileSync(file,data)
 else assert(read(file)===data,'Drift '+file)
}
const hash=createHash('sha256').update(read('contracts/openapi.json')).digest('hex')
check('src/lib/api/routes.generated.ts','// OpenAPI 3.3.0 '+hash+'\nexport const endpoints = '+JSON.stringify(Object.fromEntries(routes),null,2)+' as const\n')
// Required-only anyOf branches otherwise generate "unknown". Expand the same
// property definitions into complete object variants for TS only. Ajv uses the original.
const a=o.components.schemas.answerInput
const singles=['text','selectedRef','narrowScope','recoverySelection']
const keys=a.anyOf.map(v=>v.required[0])
o.components.schemas.answerInput={oneOf:keys.map(key=>{
 const allowed=singles.includes(key)?[key]:keys.filter(k=>!singles.includes(k))
 const properties=Object.fromEntries([...a.required,...allowed].map(k=>[k,a.properties[k]]))
 return {type:'object',additionalProperties:false,required:[...a.required,key],properties}
})}
check('src/lib/api/types.d.ts',astToString(await openapiTS(o)))
console.log('OpenAPI 3.3.0, types and 26 endpoints OK')
