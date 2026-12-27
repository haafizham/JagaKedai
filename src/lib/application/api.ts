import type {Pool} from 'pg'
import {connectPool,checkedUrl} from '../db/config'
import {synthetic,trustedOrigin} from '../env'
import {failure,readCommand,tokenFrom,cookieHeader,reject} from '../security/http'
import {execute,type Command} from './session'
import {routeFor,validateInput,validateResponse} from '../api/boundary'
import {drain} from './delivery'
import {render,type Document} from '../integrations/pdf'

let pool:Pool|undefined
export async function handle(request:Request){
 try{
  const origin=trustedOrigin(process.env.APP_ORIGIN)
  const url=new URL(request.url)
  const route=routeFor(request.method,url.pathname)
  const token=tokenFrom(request.headers)
  const command:Command={op:route.op,token,id:route.pattern.exec(url.pathname)?.[1]}
  if(request.method!=='GET'){
   const {body,key}=await readCommand(request,origin)
   validateInput(route,body)
   const fields=body as {stateRev?:number;mode?:string;documentRev?:number;digest?:string;runRev?:number;poRev?:number;jobRev?:number}
   if(route.op==='advance'&&!request.headers.get('accept')?.split(',').some(s=>s.trim()==='text/event-stream'))reject(400,'STREAM')
   Object.assign(command,{body,key,rev:fields.stateRev,mode:fields.mode,digest:fields.digest,
    resourceRev:fields.runRev??fields.poRev??fields.jobRev??fields.documentRev})
  }
  if(url.search){
   if(!route.cursor||url.searchParams.size!==1||!/^[-_a-zA-Z0-9]{1,80}$/.test(url.searchParams.get('cursor')??''))reject(400,'QUERY')
   // No projection currently spans two pages, so no cursors have been issued.
   reject(404,'CURSOR')
  }
  if(!token&&route.access!=='BOOTSTRAP')reject(401,'SESSION')
  pool??=connectPool(checkedUrl(process.env.DATABASE_URL,synthetic(process.env)?'test':'dev'))
  const result=await execute(pool,process.env.RATE_LIMIT_SALT??'',command,(data,proof)=>{
   if(route.op!=='pdf')validateResponse(route,data,proof)
  })
  const headers=new Headers({'Cache-Control':'private, no-store'})
  if(route.op==='pdf'){
   const doc=result.data as Document
   const bytes=render(doc)
   headers.set('Content-Type','application/pdf')
   headers.set('Content-Disposition','attachment; filename="JagaKedai-'+doc.number+'.pdf"')
   headers.set('X-Content-Type-Options','nosniff')
   return new Response(new Uint8Array(bytes),{headers})
  }
  if(token&&(route.op==='session'||route.op==='retry'||route.op==='decide'&&'status' in result.data&&result.data.status==='APPROVED')){
   await drain(pool,token)
  }
  if(route.op==='advance'&&Array.isArray(result.data)){
   headers.set('Content-Type','text/event-stream')
   return new Response(result.data.map(e=>'id: '+e.seq+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),{headers})
  }
  if(result.token)headers.set('Set-Cookie',cookieHeader(result.token,origin))
  return Response.json(result.data,{headers})
 }catch(error){return failure(error)}
}
