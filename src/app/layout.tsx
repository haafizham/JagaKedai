import './globals.css'
import {Shell} from '@/components/shell'
export const metadata={title:{default:'Beranda · JagaKedai',template:'%s · JagaKedai'},description:'Rencanakan belanja kedai dengan data simulasi.'}
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="id"><body className="jk-ui"><Shell>{children}</Shell></body></html>
}
