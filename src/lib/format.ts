const number=new Intl.NumberFormat('id-ID',{maximumFractionDigits:0})
export const idr=(n:number)=>(n<0?'−':'')+'Rp'+number.format(Math.abs(n))
export function parseBudget(s:string){
 return /^\d+$/.test(s)&&Number(s)<=1_000_000_000?Number(s):null
}
