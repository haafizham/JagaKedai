import {expect,test} from 'vitest'
import {render} from '../src/lib/integrations/pdf'
const input={number:'JK-123456789ABC',at:new Date('2026-12-27T20:40:00Z'),version:2,supplier:'SUP-KEMAS',
 rows:[{ingredient:'KMS',packSize:100,packs:2,packPriceIdr:50000,costIdr:100000}],shippingIdr:15000,totalIdr:115000}
test('A1 PDF A4 JagaKedai, WIB, nilai dan struktur',()=>{
 const bytes=render(input)
 const pdf=bytes.toString('latin1')
 const plain=render(input,false).toString('latin1')
 const labels=(s:string)=>s.match(/\(.*\) Tj/g)
 expect(labels(plain)).toEqual(labels(pdf))
 expect(plain).not.toContain('16 18 m')
 expect(pdf).toContain('16 18 m')
 expect(pdf).toContain('KMS Kemasan · 2 x 100 pcs · Rp50.000/pak')
 expect(pdf.split('\n').find(line=>line.includes('KMS'))).toContain('Rp100.000')
 for(const text of ['%PDF-1.4','595 842','JagaKedai','JK-123456789ABC','CONTOH · PESANAN FIKTIF','03.40','WIB','Rp115.000','Rp15.000','Rp100.000','Rp50.000','KMS','%%EOF'])expect(pdf).toContain(text)
 expect(pdf.slice(Number(pdf.split('startxref\n')[1]!.split('\n')[0]))).toMatch(/^xref/)
 expect(()=>render({...input,totalIdr:1})).toThrow()
 expect(()=>render({...input,number:'(injection)'})).toThrow()
})
