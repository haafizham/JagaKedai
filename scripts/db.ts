import {migrate} from './migrate'
const args=process.argv.slice(2)
if(args.length && args.join(' ')!=='--test')throw Error('Gunakan --test atau tanpa argumen untuk dev')
migrate(args.length?'test':'dev').then(result=>console.log('001',result)).catch(e=>{
 console.error('Migrasi gagal',e.code??'CONFIG',e.position??'')
 process.exitCode=1
})
