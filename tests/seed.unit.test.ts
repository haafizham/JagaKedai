import {test,expect} from 'vitest'
import {checkSeed} from '../src/lib/db/seed'
import seed from '../fixtures/scenario.json'
import example from '../fixtures/recovery.json'
test('A5 C19 four price changes are proposals only',()=>{
 checkSeed(seed)
 expect([seed.ingredients.length,seed.menus.length,seed.listings.length,seed.priceDocument.length,new Set(seed.priceDocument.map(d=>d.supplier)).size]).toEqual([12,8,24,4,3])
 expect(seed.priceDocument.find(p=>p.packSize===500)).toMatchObject({ingredient:'CBR',oldPackPriceIdr:33000,newPackPriceIdr:44550})
 expect(example.policy.commitments[0]?.committedPortions).toBe(80)
 const altered=structuredClone(seed)
 altered.priceDocument[0]!.oldPackPriceIdr++
 expect(()=>checkSeed(altered)).toThrow()
 expect(()=>checkSeed({...seed,...{upload:'<script>'}})).toThrow()
})
