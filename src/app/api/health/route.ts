import {synthetic} from '@/lib/env'
export const dynamic='force-dynamic'
export function GET(){
  const headers=new Headers({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'})
  if(synthetic(process.env)) {
    headers.set('X-JK-Test-Scope','synthetic-isolated-v1')
    // Firefox otherwise sends an opaque Origin for same-origin POSTs from this test document.
    headers.set('Referrer-Policy','same-origin')
  }
  return Response.json({ready:true},{headers})
}
