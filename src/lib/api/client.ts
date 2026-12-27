import {endpoints} from './routes.generated'
import type {operations} from './types'
type Id=keyof operations
type Payload<K extends Id>=operations[K] extends {requestBody:{content:{'application/json':infer D}}}?D:never
export type Input<K extends Id>=Payload<K>
type Target<K extends Id>=(typeof endpoints)[K]['path'] extends `${string}{id}${string}`?{id:string}:{id?:never}
type Args<K extends Id>=Target<K>&([Payload<K>] extends [never]?{key?:never;body?:never}:{key:string;body:Payload<K>})
export function send<K extends Id>(id:K,params:Args<K>,signal?:AbortSignal){
 const {path,method}=endpoints[id]
 if(params.id!==undefined&&!/^[A-Za-z0-9_-]{1,80}$/.test(params.id))throw Error('Referensi tidak sah')
 const headers=new Headers({Accept:id==='advance'?'text/event-stream':id==='pdf'?'application/pdf':'application/json'})
 if(params.key){headers.set('Content-Type','application/json');headers.set('Idempotency-Key',params.key)}
 return fetch(path.replace('{id}',params.id??''),{method,signal,headers,credentials:'same-origin',redirect:'error',
  cache:'no-store',body:params.body===undefined?undefined:JSON.stringify(params.body)})
}
