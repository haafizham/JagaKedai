import {test,expect} from 'vitest'
import {readCommand,cookieHeader,tokenFrom} from '../src/lib/security/http'
test('origin must match trusted config even if Host differs',async()=>{
 const origin='http://127.0.0.1:3100'
 const req=(value:string)=>new Request('http://other.invalid/api/session',{method:'POST',body:'{}',headers:{Origin:value,'Idempotency-Key':'test-request-key-1','Content-Type':'application/json'}})
 for(const wrong of ['','null',origin+'/',origin+','+origin,'http://localhost:3100',origin+'@example.com'])
  await expect(readCommand(req(wrong),origin)).rejects.toMatchObject({status:403})
 expect((await readCommand(req(origin),origin)).body).toEqual({})
 expect(cookieHeader('dummy','https://example.org').includes('Secure')).toBe(true)
 expect(()=>tokenFrom(new Headers({cookie:'jk_session=a; jk_session=b'}))).toThrow()
})
