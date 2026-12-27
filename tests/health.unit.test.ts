import {expect,test} from 'vitest'
import {trustedOrigin,synthetic} from '@/lib/env'
import {GET} from '@/app/api/health/route'
test('health is minimal and private',async()=>{
 const response=GET()
 expect(await response.json()).toStrictEqual({ready:true})
 expect(response.headers.get('cache-control')).toContain('no-store')
})
test('local synthetic mode requires explicit opt-in',()=>{
 const origin='http://127.0.0.1:3100'
 const e={...process.env,APP_ORIGIN:origin,JK_TEST_ORIGIN:origin,JK_TEST_SCOPE:'synthetic-isolated-v1',AI_ENABLED:'false',TELEGRAM_ENABLED:'false'}
 expect(synthetic(e)).toBe(true)
 expect(synthetic({...e,AI_ENABLED:'true'})).toBe(false)
 expect(synthetic({...e,APP_ORIGIN:'http://localhost:3100'})).toBe(false)
 expect(trustedOrigin(origin)).toBe(origin)
 for(const bad of [origin+'/',origin+'/x','http://example.org',undefined])expect(()=>trustedOrigin(bad)).toThrow()
})
