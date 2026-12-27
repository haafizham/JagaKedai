import {expect,test} from 'vitest'
import {checkedUrl} from '../src/lib/db/config'
test('target uji hanya role, port dan database lokal yang tepat',()=>{
 const sample='postgresql://jk_runtime_test:dummy@127.0.0.1:55432/jagakedai_test'
 expect(checkedUrl(sample,'test')===sample).toBe(true)
 for(const raw of [undefined,sample+'?host=elsewhere',sample.replace('127.0.0.1','example.com'),sample.replaceAll('test','dev'),sample.replace('runtime','migrate'),sample.replace('jagakedai_test','production')]){
  expect(()=>checkedUrl(raw,'test')).toThrow()
 }
})
