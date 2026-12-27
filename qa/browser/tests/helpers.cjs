const {test,expect}=require('@playwright/test')
const axe=require('axe-core')
const fs=require('node:fs')
const sizes=[[320,740],[360,800],[390,844],[768,1024],[1440,960]]
function observe(page){
 const issues=[]
 page.on('pageerror',e=>issues.push('pageerror '+e.name))
 page.on('console',m=>{if(m.type()==='error')issues.push('console error')})
 page.on('response',r=>{if(r.status()>=400)issues.push('HTTP '+r.status()+' '+new URL(r.url()).pathname)})
 return issues
}
async function layout(page){
 await page.evaluate(()=>document.fonts.ready)
 const clips=await page.evaluate(()=>{
  const v=[]
  if(document.documentElement.scrollWidth>innerWidth+1)v.push('horizontal scroll')
  for(const el of document.querySelectorAll('h1, h2, button, label, [data-qa-critical]')){
    const r=el.getBoundingClientRect()
    if(!r.width||!r.height)continue
    if(r.left < -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)v.push(el.tagName+' overflow')
    if(el.matches('button')&&(r.width<44||r.height<44))v.push('small button '+el.getAttribute('data-testid'))
  }
  return v
 })
 expect(clips).toEqual([])
}
async function inspect(page,label){
 await layout(page)
 const png=test.info().outputPath(label+'.png')
 await page.screenshot({path:png,fullPage:true,animations:'disabled'})
 await test.info().attach(label,{path:png,contentType:'image/png'})
 await page.evaluate(axe.source)
 const audit=await page.evaluate(async()=>{
  const r=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
  return Object.fromEntries(['violations','incomplete'].map(k=>[k,r[k].map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}))]))
 })
 const result=test.info().outputPath(label+'-axe.json')
 fs.writeFileSync(result,JSON.stringify(audit,null,2))
 await test.info().attach(label+'-axe',{path:result,contentType:'application/json'})
 expect(audit.violations,'Review automated a11y findings').toEqual([])
}
async function local(context,baseURL){
 await context.route('**/*',r=>{
   const url=new URL(r.request().url())
   return url.origin===baseURL||['data:','blob:'].includes(url.protocol)?r.continue():r.abort('blockedbyclient')
 })
 await context.routeWebSocket('**/*',ws=>ws.close())
 const res=await context.request.get(baseURL+'/api/health',{maxRedirects:0,timeout:4000})
 expect(res.status()).toBe(200)
 expect(res.headers()['x-jk-test-scope']).toBe('synthetic-isolated-v1')
 expect((await res.json()).ready).toBe(true)
}
module.exports={test,expect,sizes,observe,inspect,layout,local}
