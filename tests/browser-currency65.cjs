// Local currency checkout checks; all external payments and submissions are mocked.
const {chromium,expect}=require('@playwright/test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {spawn}=require('node:child_process')
const base='http://127.0.0.1:8466',api='https://currency-qa.invalid'
const root=path.resolve(__dirname,'..')
const receipt={name:'mock.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nMock receipt only.\n%%EOF')}
let browser,count=0
const sdk=`window.paypal={Buttons(options){let button;return {async render(container){button=document.createElement('button');button.textContent='Complete mocked PayPal payment';button.onclick=async()=>{try{const orderID=await options.createOrder();await options.onApprove({orderID})}catch(error){options.onError(error)}};container.appendChild(button)},async close(){button?.remove()}}}};`
async function setup({width=1280,rejectSubmission=false}={}){
 const context=await browser.newContext({viewport:{width,height:950},timezoneId:'Asia/Singapore'})
 await context.addInitScript(()=>localStorage.setItem('playcrows-language','en'))
 const page=await context.newPage(),state={submissions:[],paypal:[],unexpected:[],errors:[]}
 page.on('pageerror',e=>state.errors.push(e.message))
 await page.clock.setFixedTime(new Date('2026-12-06T14:00:00+08:00'))
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  const json=body=>route.fulfill({contentType:'application/json',body:JSON.stringify(body)})
  if(url.origin===base)return route.continue()
  if(url.hostname==='www.paypal.com'&&url.pathname==='/sdk/js')return route.fulfill({contentType:'text/javascript',body:sdk})
  if(url.origin===api){
   if(url.pathname.endsWith('/rpc/get_mount_preorder_campaign'))return json({active:false,starts_at:null})
   if(url.pathname.endsWith('/rpc/get_donation_event_bonus_catalog'))return json(Array.from({length:7},(_,i)=>({event_number:i+1,title:`Local bonus ${i+1}`,rewards:['Mock reward']})))
   if(url.pathname.endsWith('/functions/v1/paypal-checkout')){const body=req.postDataJSON();state.paypal.push(body);return json(body.action==='create'?{orderId:'ORDER123'}:{orderId:'ORDER123',captureId:'CAPTURE123',status:'COMPLETED',amount:'100.00',currency:'USD'})}
   if(url.pathname.endsWith('/functions/v1/submit-donation')){
    state.submissions.push(req.postDataBuffer().toString('utf8'))
    if(rejectSubmission)return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:'The PHP exchange rate has changed. Refresh the shop and review the payment amount. Current rate: 1 USD = 65 PHP.'})})
    return json({success:true,donation:{id:'local',referenceCode:'LOCAL-CURRENCY',createdAt:'2026-12-06T06:00:00Z',status:'pending'}})
   }
  }
  state.unexpected.push(req.url());return route.abort('blockedbyclient')
 })
 return {context,page,state}
}
async function finish(t,name){
 assert.deepEqual(t.state.errors,[]);assert.deepEqual(t.state.unexpected,[])
 await t.context.close();count++;console.log('PASS '+name)
}
async function amount(page,currency){
 await page.goto(base + '/?server=v1')
 const card=page.locator('article.gift-package-card').filter({has:page.getByText('$100',{exact:true})})
 await card.getByRole('button',{name:'Select DECEMBER PACKAGE',exact:true}).click()
 await page.getByRole('button',{name:currency==='PHP'?'₱ PHP':currency==='GBP'?'£ GBP':'$ USD',exact:true}).click()
}
async function payment(page){
 await page.getByRole('button',{name:'Continue',exact:true}).click()
 await page.getByPlaceholder('Enter your Login ID').fill('local-currency-test')
 await page.getByPlaceholder('Enter your in-game character name').fill('Local Currency Hero')
 await page.getByRole('button',{name:'Continue to Payment',exact:true}).click()
}
async function apply(page){
 await page.getByPlaceholder('Enter redeem code').fill('V1DEC50')
 await page.getByRole('button',{name:'Apply Code',exact:true}).click()
 await expect(page.getByRole('button',{name:'Remove',exact:true})).toBeVisible()
}
async function review(page){
 await page.getByRole('button',{name:'Continue to Receipt',exact:true}).click()
 await page.locator('#payment-receipt').setInputFiles(receipt)
 await page.getByRole('button',{name:/Continue to Bonus/i}).click()
 await page.getByRole('button',{name:/^Add 1 bundle: EVENT001/}).click()
 await page.getByRole('button',{name:'Review submission',exact:true}).click()
}
function submittedField(body,name){
 const match=body.match(new RegExp('name="'+name+'"\\r\\n\\r\\n([^\\r]+)'))
 assert.ok(match,'Missing '+name)
 return match[1]
}
async function main(){
 const preview=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','8466','--strictPort'],{cwd:root,windowsHide:true,stdio:'ignore',env:{...process.env,VITE_PLAYCROWS_SHOP_MAINTENANCE:'off',VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_mock_only',VITE_PAYPAL_CLIENT_ID:'mock-client',VITE_PAYPAL_CLIENT_ID_V1:'mock-client'}})
 try{
  const deadline=Date.now()+30000
  while(true){try{if((await fetch(base)).ok)break}catch{}assert.ok(Date.now()<deadline,'Local server started');await new Promise(r=>setTimeout(r,200))}
  browser=await chromium.launch({headless:true,channel:'msedge'})
  for(const [currency,full,discounted,rate] of [['PHP','₱6,500','₱3,250','65'],['GBP','£79.00','£39.50','0.79']]){
   for(const promo of [false,true]){
    const t=await setup({width:currency==='PHP'?390:1280}),{page,state}=t
    await amount(page,currency);await expect(page.getByText(full,{exact:true})).toBeVisible()
    if(currency==='PHP')await expect(page.getByText('1 USD = ₱65',{exact:true})).toBeVisible()
    await payment(page);await page.getByRole('button',{name:/GCash/}).click()
    await expect(page.getByTestId('v1-cumulative-estimate')).toContainText('$400')
    if(promo)await apply(page)
    const expected=promo?discounted:full
    await expect(page.getByText(expected,{exact:true}).first()).toBeVisible()
    if(currency==='PHP')await expect(page.getByText('1 USD = ₱65',{exact:true})).toBeVisible()
    await review(page)
    await expect(page.getByText(expected,{exact:true}).first()).toBeVisible()
    await expect(page.getByTestId('v1-cumulative-estimate')).toContainText('$400')
    await page.getByRole('button',{name:'Submit Donation Form',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Donation Form Submitted',exact:true})).toBeVisible()
    assert.equal(state.submissions.length,1)
    assert.equal(submittedField(state.submissions[0],'quotedCurrencyRate'),rate)
    assert.equal(submittedField(state.submissions[0],'currency'),currency)
    assert.equal(submittedField(state.submissions[0],'amount'),'100')
    assert.equal(submittedField(state.submissions[0],'selectedPackageAmount'),'100')
    assert.equal(submittedField(state.submissions[0],'packageQuantity'),'1')
    if(promo)assert.equal(submittedField(state.submissions[0],'promoCode'),'V1DEC50')
    await finish(t,currency+' '+(promo?'50% voucher':'regular price')+' display, review and quoted-rate submission')
   }
  }
  {
   const t=await setup(),{page,state}=t
   await amount(page,'PHP');await payment(page);await apply(page)
   await page.getByRole('button',{name:/^PayPal/}).click()
   await expect(page.getByRole('button',{name:'Remove',exact:true})).toHaveCount(0)
   await expect(page.getByText('1 USD = ₱65',{exact:true})).toHaveCount(0)
   await expect(page.getByText('$100',{exact:true}).first()).toBeVisible()
   await expect(page.getByTestId('v1-cumulative-estimate')).toContainText('$400')
   await page.getByRole('button',{name:'Complete mocked PayPal payment',exact:true}).click()
   await expect(page.getByRole('heading',{name:/Choose your bonus rewards/i})).toBeVisible()
   assert.equal(state.paypal.length,2);assert.ok(state.paypal.every(body=>body.promoCode===null))
   await page.getByRole('button',{name:/^Add 1 bundle: EVENT001/}).click()
   await page.getByRole('button',{name:'Review submission',exact:true}).click()
   await page.getByRole('button',{name:'Submit Donation Form',exact:true}).click()
   await expect(page.getByRole('heading',{name:'Donation Form Submitted',exact:true})).toBeVisible()
   assert.equal(submittedField(state.submissions[0],'currency'),'USD')
   assert.equal(submittedField(state.submissions[0],'quotedCurrencyRate'),'1')
   assert.equal(submittedField(state.submissions[0],'amount'),'100')
   await finish(t,'Switch PHP voucher checkout to PayPal: USD regular price, 4× credit, quote1')
  }
  {
   const t=await setup({rejectSubmission:true}),{page}=t
   await amount(page,'PHP');await payment(page);await page.getByRole('button',{name:/GCash/}).click();await review(page)
   await page.getByRole('button',{name:'Submit Donation Form',exact:true}).click()
   await expect(page.getByRole('alert')).toContainText('Refresh the shop and review the payment amount')
   await expect(page.getByRole('heading',{name:'Donation Form Submitted',exact:true})).toHaveCount(0)
   await finish(t,'Stale-rate server rejection remains visible and does not report success')
  }
  console.log(count+' currency browser scenarios passed. No live payments or donations created.')
 }finally{await browser?.close();preview.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})

