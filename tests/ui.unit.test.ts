import {test,expect} from 'vitest'
import {idr,parseBudget} from '../src/lib/format'
test('IDR utuh dengan minus dan input rupiah bulat',()=>{
 expect(idr(0)).toBe('Rp0')
 expect(idr(-15417)).toBe('−Rp15.417')
 expect(idr(3401600)).toBe('Rp3.401.600')
 expect(parseBudget('3400000')).toBe(3400000)
 for(const s of ['1e4','-1','1,2','', '34.00', '9007199254740992'])expect(parseBudget(s)).toBeNull()
})
