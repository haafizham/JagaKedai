// Targets the future app. No fake UI, API responses or production endpoints.
const {test,expect,sizes,observe,inspect,local}=require('./helpers.cjs')
const answers={
  "mainPlan": {
    "totalIdr": 3365550
  },
  "replans": {
    "rejectUnggas": {
      "totalIdr": 3516550
    }
  },
  "cycleRevised": {
    "cashAfterPOIdr": 2983450
  },
  "budget1500000": {
    "totalPortions": 160,
    "plan": {
      "totalIdr": 1458050
    }
  }
}
const routes=['/','/pesanan','/menu','/stok','/riwayat','/tentang']
test.beforeEach(async({context,baseURL})=>local(context,baseURL))
async function ready(page,path='/'){
 const response=await page.goto(path)
 expect(response?.status()).toBe(200)
 await expect(page).toHaveURL(new URL(path,test.info().project.use.baseURL).href)
 await expect(page.getByRole('main')).toHaveAttribute('data-ready','true')
 await expect(page.getByRole('heading',{level:1})).toHaveCount(1)
 await expect(page.getByTestId('demo-label')).toContainText(/simulasi|fiktif/i)
}
for(const [width,height] of sizes){
 test('@app six routes '+width,async({page})=>{
  test.setTimeout(120000)
  const issues=observe(page)
  await page.setViewportSize({width,height})
  for(const path of routes){
   await ready(page,path)
   await inspect(page,(path.slice(1)||'home')+'-'+width)
  }
  expect(issues).toEqual([])
 })
 test('@visual compare '+width, async({page})=>{
  test.setTimeout(120000)
  await page.setViewportSize({width,height})
  for(const path of routes){
   await ready(page,path)
   await expect(page).toHaveScreenshot((path.slice(1)||'home')+'-'+width+'.png',{fullPage:true})
  }
 })
}
const readOrders=async(ctx)=>{
 const r=await ctx.request.get('/api/purchase-orders',{maxRedirects:0})
 expect(r.status()).toBe(200)
 const body=await r.json()
 expect(Array.isArray(body.items)).toBe(true)
 return body.items
}
async function act(page,id,suffix){
 const response=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.endsWith(suffix))
 await page.getByTestId(id).click()
 expect((await response).ok()).toBe(true)
}
async function plan(page,budget){
 await ready(page,'/stok')
 await act(page,'price-sample-manual','/price-documents/sample')
 await expect(page.getByTestId('price-row')).toHaveCount(4)
 await act(page,'price-confirm','/confirm')
 await ready(page,'/')
 await page.getByTestId('target-example').click()
 if(budget!==undefined)await page.getByTestId('budget-idr').fill(String(budget))
 await act(page,'manual-plan','/runs')
 await expect(page.getByTestId('purchase-card')).toBeVisible()
}
async function amount(page,n){
 const total=page.getByTestId('purchase-total')
 await expect(total).toHaveAttribute('data-idr',String(n))
 await expect(total).toContainText(new Intl.NumberFormat('id-ID').format(n))
}
async function approve(page){
 const card=page.getByTestId('purchase-card')
 const warnings=card.getByTestId('required-ack')
 for(const warning of await warnings.all())await warning.check()
 await act(page,'approve-purchase','/decide')
}
test('@app A6 B12 C17 D21 manual purchase, isolation, rejection, revised order and receipt',async({page,browser,baseURL,context})=>{
 test.setTimeout(120000)
 const issues=observe(page)
 await plan(page)
 await amount(page,answers.mainPlan.totalIdr)
 await inspect(page,'main-plan')
 expect(await readOrders(context)).toHaveLength(0)
 await approve(page)
 const active=async()=> (await readOrders(context)).filter(o=>o.status==='SENT')
 await expect.poll(async()=> (await active()).length).toBe(4)
 const initial=await active()
 expect(initial.reduce((total,o)=>total+o.totalIdr,0)).toBe(answers.mainPlan.totalIdr)
 const failed=initial.find(o=>o.supplier==='SUP-UNGGAS')
 for(const o of initial)expect(o.notifications.some(n=>n.kind==='ORDER'&&n.status==='SIMULATED')).toBe(true)
 const second=await browser.newContext({baseURL,serviceWorkers:'block'})
 try{
  await local(second,baseURL)
  const tab=await second.newPage()
  await ready(tab)
  expect(await readOrders(second)).toHaveLength(0)
  const pdf=await second.request.get('/api/purchase-orders/'+failed.id+'/pdf',{maxRedirects:0})
  expect(pdf.status()).toBe(404)
 }finally{await second.close()}
 await ready(page,'/pesanan')
 await act(page,'reject-'+failed.id,'/reply')
 await ready(page)
 await amount(page,answers.replans.rejectUnggas.totalIdr)
 await page.reload()
 await amount(page,answers.replans.rejectUnggas.totalIdr)
 expect(await active()).toHaveLength(3)
 await inspect(page,'revised-plan')
 await approve(page)
 await expect.poll(async()=> (await active()).reduce((n,o)=>n+o.totalIdr,0)).toBe(answers.replans.rejectUnggas.totalIdr)
 const current=await active()
 expect(current).toHaveLength(3)
 for(const sup of ['SUP-TANI','SUP-KEMAS'])expect(current.find(o=>o.supplier===sup).id).toBe(initial.find(o=>o.supplier===sup).id)
 await ready(page,'/pesanan')
 for(const o of current){
   await act(page,'confirm-'+o.id,'/reply')
   await act(page,'receive-'+o.id,'/receive')
 }
 await page.reload()
 expect((await readOrders(context)).filter(o=>o.status==='RECEIVED')).toHaveLength(3)
 await expect(page.getByTestId('receive-'+current[0].id)).toHaveCount(0)
 await ready(page,'/riwayat')
 await expect(page.getByTestId('cash-balance')).toHaveAttribute('data-idr',String(answers.cycleRevised.cashAfterPOIdr))
 expect(issues).toEqual([])
})
test('@app B9 reduction needs two separate acknowledgements',async({page,context})=>{
 const issues=observe(page)
 await plan(page,1500000)
 const b=answers.budget1500000
 await amount(page,b.plan.totalIdr)
 await expect(page.getByTestId('covered-portions')).toContainText(String(b.totalPortions))
 const confirm=page.getByTestId('approve-purchase')
 await expect(confirm).toBeDisabled()
 for(const code of ['REDUCED_PORTIONS','NO_SAFETY']){
  const ack=page.locator('[data-testid="required-ack"][data-code="'+code+'"]')
  await expect(ack).not.toBeChecked()
  await expect(confirm).toBeDisabled()
  await ack.check()
 }
 expect(await readOrders(context)).toHaveLength(0)
 await approve(page)
 await expect.poll(async()=> (await readOrders(context)).reduce((n,o)=>n+o.totalIdr,0)).toBe(b.plan.totalIdr)
 expect(issues).toEqual([])
})

test('@app F32 pemulihan pemilik, batas terpisah dan PO tersimpan',async({page,context})=>{
 test.setTimeout(120000)
 await ready(page,'/stok')
 await act(page,'price-sample-manual','/price-documents/sample')
 await act(page,'price-confirm','/confirm')
 await ready(page)
 await page.getByTestId('recovery-example').click()
 await act(page,'manual-plan','/runs')
 await amount(page,3365550)
 await approve(page)
 const sent=async()=> (await readOrders(context)).filter(o=>o.status==='SENT')
 await expect.poll(async()=> (await sent()).length).toBe(4)
 const orders=await sent()
 await ready(page,'/pesanan')
 await act(page,'reject-'+orders.find(o=>o.supplier==='SUP-UNGGAS').id,'/reply')
 await ready(page)
 const options=page.getByTestId('recovery-option')
 await expect(options).toHaveCount(3)
 await expect(options.nth(1)).toHaveAttribute('data-total','242')
 await expect(options.nth(1)).toHaveAttribute('data-add','1600')
 await expect(options.nth(1)).toHaveAttribute('data-spend-diff','16500')
 await expect(page.getByTestId('increment-risk')).toHaveAttribute('data-min','6')
 await expect(page.getByTestId('cash-step')).toHaveAttribute('data-released','70400')
 const input=page.getByTestId('extra-sold')
 const slider=page.getByTestId('extra-sold-range')
 const delta=page.getByTestId('result-delta')
 const viewport=page.viewportSize()
 if(viewport.width===390 && viewport.height===844)await expect(options.first()).toBeInViewport({ratio:1})
 await expect(page.getByTestId('increment-risk')).toContainText(/6\s+dari\s+7/)
 await expect(slider).toHaveAttribute('type','range')
 await expect(slider).toHaveAccessibleName(/.+/)
 await expect(input).toHaveAccessibleName(/.+/)
 await expect(input).toHaveAttribute('type','number')
 const previous=(await sent()).map(x=>[x.id,x.totalIdr]).sort()
 await input.fill('5')
 await expect(slider).toHaveValue('5')
 await expect(delta).toHaveAttribute('data-idr','-15417')
 await expect(delta).toBeVisible()
 await expect(delta).toContainText(/15\.417/)
 await slider.press('ArrowRight')
 await expect(input).toHaveValue('6')
 await expect(delta).toHaveAttribute('data-idr','5367')
 await expect(delta).toContainText(/5\.367/)
 await input.fill('5')
 await expect(delta).toHaveAttribute('data-idr','-15417')
 await input.fill('6')
 await expect(slider).toHaveValue('6')
 await expect(delta).toHaveAttribute('data-idr','5367')
 expect((await sent()).map(x=>[x.id,x.totalIdr]).sort()).toEqual(previous)
 await options.nth(1).click()
 await act(page,'review-option','/answer')
 await amount(page,3401600)
 const acks=page.getByTestId('required-ack')
 for(const code of ['REDUCED_PORTIONS','RAISE_LIMIT','MARGIN_RISK'])
  await expect(acks.and(page.locator('[data-code="'+code+'"]'))).not.toBeChecked()
 await expect(page.getByTestId('approve-purchase')).toBeDisabled()
 expect((await sent()).map(o=>o.id).sort()).toEqual(orders.filter(o=>o.supplier!=='SUP-UNGGAS').map(o=>o.id).sort())
 await approve(page)
 await expect.poll(async()=> (await sent()).reduce((n,o)=>n+o.totalIdr,0)).toBe(3401600)
 const kept=orders.find(o=>o.supplier==='SUP-KEMAS')
 expect((await sent()).some(o=>o.id===kept.id)).toBe(true)
})

test('@app F32 batalkan pratinjau tanpa mutasi PO',async({page,context})=>{
 test.setTimeout(120000)
 await ready(page,'/stok')
 await act(page,'price-sample-manual','/price-documents/sample')
 await act(page,'price-confirm','/confirm')
 await ready(page)
 await page.getByTestId('recovery-example').click()
 await act(page,'manual-plan','/runs')
 await amount(page,3365550)
 await approve(page)
 const sent=async()=> (await readOrders(context)).filter(o=>o.status==='SENT')
 await expect.poll(async()=> (await sent()).length).toBe(4)
 const orders=await sent()
 await ready(page,'/pesanan')
 await act(page,'reject-'+orders.find(o=>o.supplier==='SUP-UNGGAS').id,'/reply')
 await ready(page)
 const options=page.getByTestId('recovery-option')
 await expect(options).toHaveCount(3)
 await expect(options.nth(1)).toHaveAttribute('data-total','242')
 await expect(options.nth(1)).toHaveAttribute('data-add','1600')
 await expect(options.nth(1)).toHaveAttribute('data-spend-diff','16500')
 await options.nth(1).click()
 await act(page,'review-option','/answer')
 await amount(page,3401600)
 const acks=page.getByTestId('required-ack')
 for(const code of ['REDUCED_PORTIONS','RAISE_LIMIT','MARGIN_RISK'])
  await expect(acks.and(page.locator('[data-code="'+code+'"]'))).not.toBeChecked()
 await expect(page.getByTestId('approve-purchase')).toBeDisabled()
 expect((await sent()).map(o=>o.id).sort()).toEqual(orders.filter(o=>o.supplier!=='SUP-UNGGAS').map(o=>o.id).sort())
 const before=await readOrders(context)
 await act(page,'cancel-recovery','/cancel')
 await expect(options).toHaveCount(0)
 await expect(page.getByTestId('approve-purchase')).toHaveCount(0)
 const byId=a=>a.map(({id,status,poRev,totalIdr})=>[id,status,poRev,totalIdr]).sort((x,y)=>x[0].localeCompare(y[0]))
 expect(byId(await readOrders(context))).toEqual(byId(before))
 await page.reload()
 await ready(page)
 await expect(page.getByTestId('approve-purchase')).toHaveCount(0)
 expect(byId(await readOrders(context))).toEqual(byId(before))
})
