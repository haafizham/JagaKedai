import {readFileSync,mkdirSync} from 'node:fs'
import sharp from 'sharp'
const data=JSON.parse(readFileSync('fixtures/scenario.json','utf8'))
const money=n=>'Rp'+n.toLocaleString('id-ID')
const lines=data.priceDocument.map((p,i)=>{
 const ingredient=data.ingredients.find(x=>x.sku===p.ingredient)
 const fields=[p.supplier,p.ingredient,ingredient.name,p.packSize+' '+ingredient.unit,money(p.oldPackPriceIdr),money(p.newPackPriceIdr)]
 return fields.map((v,j)=>{
   if(!/^[\w .-]+$/.test(v))throw Error('Teks tidak valid')
   return '<text x="'+[42,266,370,725,890,1090][j]+'" y="'+(212+62*i)+'">'+v+'</text>'
 }).join('')
})
const svg=`<svg width="1300" height="500" xmlns="http://www.w3.org/2000/svg"><rect width="1300" height="500" fill="white"/>
<g font-family="Arial" font-size="24" fill="#172B28">
<text x="42" y="69" font-size="34" font-weight="bold">JagaKedai · CONTOH · Daftar harga baru</text>
<text x="42" y="142">Pemasok</text><text x="266" y="142">SKU</text><text x="370" y="142">Bahan</text>
<text x="725" y="142">Kemasan</text><text x="890" y="142">Harga lama</text><text x="1090" y="142">Usulan baru</text>
<path stroke="#105C49" d="M42 162H1258"/>${lines.join('')}
<text x="42" y="465">Data fiktif. Periksa dan konfirmasikan sebelum harga berlaku.</text></g></svg>`
mkdirSync('public/demo-assets',{recursive:true})
await sharp(Buffer.from(svg)).png().toFile('public/demo-assets/daftar-harga-baru.png')
