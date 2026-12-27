import seed from '../../../fixtures/scenario.json'
type Item={ingredient:string;packSize:number;packs:number;packPriceIdr:number;costIdr:number}
export type Document={number:string;at:Date;version:number;supplier:string;rows:Item[];shippingIdr:number;totalIdr:number}
const idr=(n:number)=>'Rp'+n.toLocaleString('id-ID')
const escape=(text:string)=>text.replace(/[^ -~·]/g,' ').replace(/[()\\]/g,'\\$&')

// One A4 page. Only fixed strings, verified numbers and synthetic catalog labels.
export function render(po:Document,logo=true){
 const supplier=seed.suppliers.find(s=>s.code===po.supplier)
 if(!supplier||!/^JK-[A-F0-9-]{12}$/.test(po.number)||!po.rows.length||po.rows.length>12||
  ![po.version,po.totalIdr,po.shippingIdr].every(n=>Number.isSafeInteger(n)&&n>=0)||
  po.totalIdr!==po.rows.reduce((n,l)=>n+l.costIdr,po.shippingIdr))throw Error('Invalid PO')
 const commands:string[]=[]
 const dark='0.06 0.16 0.14',green='0.06 0.36 0.29'
 function text(x:number,y:number,s:string,size=10,bold=false,color=dark){
  commands.push(color+' rg BT /F'+(bold?2:1)+' '+size+' Tf '+x+' '+y+' Td ('+escape(s)+') Tj ET')
 }
 function line(y:number){commands.push('0.68 0.74 0.72 RG 0.6 w 38 '+y+' m 557 '+y+' l S')}
 const date=po.at.toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 // A vector rendering of ui/mark.svg, independent from all printable text.
 if(logo)commands.push('q 0.86 0 0 -0.86 38 809 cm '+green+' rg',
  '12 0 m 28 0 l 34.63 0 40 5.37 40 12 c 40 28 l 40 34.63 34.63 40 28 40 c',
  '12 40 l 5.37 40 0 34.63 0 28 c 0 12 l 0 5.37 5.37 0 12 0 c f',
  '1 J 1 j 4 w 1 G 10 10 m 10 30 l 30 30 l S',
  '0.68 0.91 0.71 RG 16 18 m 20.5 22.5 l 31 11 l S Q')
 text(logo?82:38,784,'JagaKedai',21,true,green)
 text(358,786,'CONTOH · PESANAN FIKTIF',13,true)
 line(760)
 text(38,722,'Pesanan pembelian',23,true)
 text(380,725,po.number,15,true)
 text(38,695,date+' WIB   /   Katalog v'+po.version+'   /   Mesin 3.3.0')
 text(38,657,'PEMBELI',9,true,green)
 text(280,657,'PEMASOK',9,true,green)
 text(38,639,seed.store.name,11,true)
 text(280,639,supplier.name,11,true)
 // Keep a row in one text operation so copying and printing preserve column associations.
 function table(y:number,cells:string[],color=dark){
  const [name,size,count,price,total]=cells
  const detail=name+' · '+count+' x '+size+' · '+price+'/pak'
  const row=detail+' '+'.'.repeat(Math.max(2,79-detail.length-total!.length))+' '+total
  commands.push(color+' rg BT /F3 10.5 Tf 38 '+y+' Td ('+escape(row)+') Tj ET')
 }
 table(594,['Bahan','Isi','Pak','Harga','Jumlah'],green)
 line(583)
 let y=570
 for(const l of po.rows){
  const i=seed.ingredients.find(i=>i.sku===l.ingredient)
  if(!i||![l.packs,l.packSize,l.packPriceIdr].every(n=>Number.isSafeInteger(n)&&n>0)||
   l.packs*l.packPriceIdr!==l.costIdr)throw Error('Invalid line')
  const cells=[i.sku+' '+i.name,l.packSize+' '+i.unit,String(l.packs),idr(l.packPriceIdr),idr(l.costIdr)]
  table(y,cells)
  y-=26
 }
 line(y+10)
 text(307,y-10,'Barang')
 text(464,y-10,idr(po.totalIdr-po.shippingIdr))
 text(307,y-29,'Ongkir')
 text(464,y-29,idr(po.shippingIdr))
 line(y-42)
 text(307,y-67,'Total pesanan',13,true)
 text(449,y-67,idr(po.totalIdr),13,true,green)
 line(93)
 text(38,70,'Simulasi JagaKedai. Dokumen ini tidak menimbulkan kewajiban pembayaran.',10,true)
 text(38,51,'Data contoh  /  Rincian saat disetujui')
 text(514,51,'1 / 1')
 const stream=commands.join('\n')+'\n'
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 7 0 R >> >> /Contents 6 0 R >>',
  ...['Helvetica','Helvetica-Bold'].map(font=>'<< /Type /Font /Subtype /Type1 /Encoding /WinAnsiEncoding /BaseFont /'+font+' >>'),
  '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream',
  '<< /Type /Font /Subtype /Type1 /Encoding /WinAnsiEncoding /BaseFont /Courier >>']
 let pdf='%PDF-1.4\n%âãÏÓ\n'
 const offsets=objects.map((obj,i)=>{
  const offset=pdf.length
  pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
  return String(offset).padStart(10,'0')+' 00000 n \n'
 })
 const start=pdf.length
 pdf+='xref\n0 8\n0000000000 65535 f \n'+offsets.join('')+'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n'
 return Buffer.from(pdf,'latin1')
}
