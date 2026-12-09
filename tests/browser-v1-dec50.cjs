// Local preview only. Every external request is mocked or blocked.
const {chromium,expect}=require('@playwright/test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {spawn}=require('node:child_process')
const base='http://127.0.0.1:8462',api='https://voucher-qa.invalid'
const root=path.resolve(__dirname,'..')
const active='2026-12-06T12:00:00+08:00',expired='2026-12-07T12:00:00+08:00'
const receipt={name:'mock.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nMock receipt only.\n%%EOF')}
let browser,count=0
const sdk=`window.paypal={Buttons(options){let button;return {async render(container){button=document.createElement('button');button.textContent='Complete mocked PayPal payment';button.onclick=async()=>{try{const orderID=await options.createOrder();await options.onApprove({orderID})}catch(error){options.onError(error)}};container.appendChild(button)},async close(){button?.remove()}}}};`
async function setup({locale='en',width=1280,time=active}={}){
 const context=await browser.newContext({viewport:{width,height:950},timezoneId:'Asia/Singapore'})
 await context.addInitScript(code=>localStorage.setItem('playcrows-language',code),locale)
 const page=await context.newPage(),state={submissions:[],paypal:[],unexpected:[],errors:[]}
 page.on('pageerror',e=>state.errors.push(e.message))
 await page.clock.setFixedTime(new Date(time))
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  const json=body=>route.fulfill({contentType:'application/json',body:JSON.stringify(body)})
  if(url.origin===base)return route.continue()
  if(url.hostname==='www.paypal.com'&&url.pathname==='/sdk/js')return route.fulfill({contentType:'text/javascript',body:sdk})
  if(url.origin===api){
   if(url.pathname.endsWith('/rpc/get_mount_preorder_campaign'))return json({active:false,starts_at:null})
   if(url.pathname.endsWith('/rpc/get_donation_event_bonus_catalog'))return json(Array.from({length:7},(_,i)=>({event_number:i+1,title:`Local bonus ${i+1}`,rewards:['Mock reward']})))
   if(url.pathname.endsWith('/functions/v1/paypal-checkout')){const body=req.postDataJSON();state.paypal.push(body);return json(body.action==='create'?{orderId:'ORDER123'}:{orderId:'ORDER123',captureId:'CAPTURE123',status:'COMPLETED',amount:'100.00',currency:'USD'})}
   if(url.pathname.endsWith('/functions/v1/submit-donation')){state.submissions.push(req.postDataBuffer().toString('utf8'));return json({success:true,donation:{id:'local',referenceCode:'LOCAL-VOUCHER',createdAt:'2026-12-06T04:00:00Z',status:'pending'}})}
  }
  state.unexpected.push(req.url());return route.abort('blockedbyclient')
 })
 return {context,page,state}
}
async function finish(t,name){
 assert.deepEqual(t.state.errors,[]);assert.deepEqual(t.state.unexpected,[])
 await t.context.close();count++;console.log('PASS '+name)
}
async function payment(page,quantity=2){
 await page.goto(base + '/?server=v1')
 const card=page.locator('article.gift-package-card').filter({has:page.getByText('$50',{exact:true})})
 await card.getByRole('button',{name:'Select DECEMBER PACKAGE',exact:true}).click()
 await page.getByRole('spinbutton').fill(String(quantity))
 await page.getByRole('button',{name:'Continue',exact:true}).click()
 await page.getByPlaceholder('Enter your Login ID').fill('local-voucher-test')
 await page.getByPlaceholder('Enter your in-game character name').fill('Local Voucher Hero')
 await page.getByRole('button',{name:'Continue to Payment',exact:true}).click()
}
async function apply(page){
 await page.getByPlaceholder('Enter redeem code').fill(' v1dec50 ')
 await page.getByRole('button',{name:'Apply Code',exact:true}).click()
 await expect(page.getByRole('button',{name:'Remove',exact:true})).toBeVisible()
 await expect(page.getByText(/50% discount applied/i)).toBeVisible()
}
async function review(page){
 await page.getByRole('button',{name:'Continue to Receipt',exact:true}).click()
 await page.locator('#payment-receipt').setInputFiles(receipt)
 await page.getByRole('button',{name:/Continue to Bonus/i}).click()
 await page.getByRole('button',{name:/^Add 1 bundle: EVENT001/}).click()
 await page.getByRole('button',{name:'Review submission',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Review Your Submission',exact:true})).toBeVisible()
}
async function expire(page){
 await page.clock.setFixedTime(new Date(expired))
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
}
async function main(){
 const preview=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','8462','--strictPort'],{cwd:root,windowsHide:true,stdio:'ignore',env:{...process.env,VITE_PLAYCROWS_SHOP_MAINTENANCE:'off',VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_mock_only',VITE_PAYPAL_CLIENT_ID:'mock-client',VITE_PAYPAL_CLIENT_ID_V1:'mock-client'}})
 try{
  const deadline=Date.now()+30000
  while(true){try{if((await fetch(base)).ok)break}catch{}assert.ok(Date.now()<deadline,'Local server started');await new Promise(r=>setTimeout(r,200))}
  browser=await chromium.launch({headless:true,channel:'msedge'})
  for(const method of ['GCash','Wise','ByBit']){
   const t=await setup({width:method==='GCash'?390:1280}),{page,state}=t
   await payment(page);await page.getByRole('button',{name:new RegExp(method)}).click();await apply(page)
   await expect(page.getByText('Amount To Pay',{exact:true}).locator('..')).toContainText('$50')
   await review(page)
   await expect(page.getByText('Redeem Code',{exact:true}).locator('..')).toContainText('V1DEC50')
   await expect(page.getByText('Amount To Pay',{exact:true}).locator('..')).toContainText('$50')
   await page.getByRole('button',{name:'Submit Donation Form',exact:true}).click()
   await expect(page.getByRole('heading',{name:'Donation Form Submitted',exact:true})).toBeVisible()
   assert.equal(state.submissions.length,1)
   assert.match(state.submissions[0],/name="promoCode"\r\n\r\nV1DEC50/)
   assert.match(state.submissions[0],/name="amount"\r\n\r\n100/)
   assert.match(state.submissions[0],/name="packageQuantity"\r\n\r\n2/)
   assert.deepEqual(state.paypal,[])
   await finish(t,method+' half-price checkout, full package value, mocked submission')
  }
  {
   const t=await setup(),{page,state}=t
   await payment(page);await apply(page)
   await page.getByRole('button',{name:/^PayPal/}).click()
   await expect(page.getByTestId('v1-cumulative-estimate')).toContainText('$400')
   await expect(page.getByRole('button',{name:'Remove',exact:true})).toHaveCount(0)
   await expect(page.getByText('V1DEC50 cannot be used with PayPal. PayPal checkout uses the regular price.',{exact:true})).toBeVisible()
   await page.getByRole('button',{name:'Apply Code',exact:true}).click()
   await expect(page.getByRole('button',{name:'Remove',exact:true})).toHaveCount(0)
   await page.getByRole('button',{name:'Complete mocked PayPal payment',exact:true}).click()
   await expect(page.getByRole('heading',{name:/Choose your bonus rewards/i})).toBeVisible()
   assert.equal(state.paypal.length,2)
   assert.ok(state.paypal.every(call=>call.promoCode===null))
   await finish(t,'PayPal switch removes discount; applying is blocked; provider receives no voucher')
  }
  {
   const t=await setup(),{page,state}=t
   await payment(page);await page.getByRole('button',{name:/GCash/}).click();await apply(page)
   await expire(page)
   await expect(page.getByRole('alert')).toContainText('V1DEC50 has expired')
   await expect(page.getByRole('button',{name:'Continue to Receipt',exact:true})).toBeDisabled()
   await page.getByRole('button',{name:'Remove',exact:true}).click()
   await expect(page.getByRole('button',{name:'Continue to Receipt',exact:true})).toBeEnabled()
   assert.equal(state.submissions.length,0)
   await finish(t,'Open payment page expires and requires removing voucher before advancing')
  }
  {
   const t=await setup(),{page,state}=t
   await payment(page);await page.getByRole('button',{name:/Wise/}).click();await apply(page);await review(page)
   await expire(page)
   await expect(page.getByRole('alert')).toContainText('V1DEC50 has expired')
   await expect(page.getByRole('button',{name:'Submit Donation Form',exact:true})).toBeDisabled()
   assert.equal(state.submissions.length,0)
   await finish(t,'Expiry at final review blocks discounted receipt submission')
  }
  for(const locale of ['en','ko','th','pt','zh-TW','ru']){
   const t=await setup({locale,width:390}),{page}=t
   await page.goto(base + '/?server=v1')
   await expect(page.getByText('V1DEC50',{exact:true})).toBeVisible()
   const cutoff=page.locator('time[datetime="2026-12-07T04:00:00.000Z"]')
   await expect(cutoff).toContainText('December 7, 2026')
   await expect(cutoff).toContainText('12:00 noon GMT+8')
   const banner=page.getByTestId('v1-event-notice')
   await expect(banner).toContainText('50%')
   await expect(banner).toContainText('PayPal')
   await expect(banner).toContainText('4')
   if(locale==='en') { await expect(banner).toContainText('All V1 payment methods'); await banner.screenshot({path:path.join(root,'../event-notice-mobile.png')}) }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await finish(t,locale+' mobile offer/code/cutoff/PayPal exclusion')
  }
  {
   const t=await setup({time:expired}),{page}=t
   await page.goto(base + '/?server=v1');await expect(page.getByText('V1DEC50',{exact:true})).toHaveCount(0)
   await payment(page);await page.getByPlaceholder('Enter redeem code').fill('V1DEC50');await page.getByRole('button',{name:'Apply Code',exact:true}).click()
   await expect(page.getByRole('button',{name:'Remove',exact:true})).toHaveCount(0)
   await expect(page.getByText(/V1DEC50 is available from December 6/)).toBeVisible()
   await finish(t,'Expired campaign has no banner and code cannot be applied')
  }
  {
   const t=await setup({time:'2026-12-06T11:59:59+08:00'}),{page}=t
   await page.goto(base + '/?server=v1')
   const notice=page.getByTestId('v1-event-notice')
   await expect(notice).toContainText('Upcoming')
   await expect(notice).toContainText('December 6, 2026')
   await expect(notice).toContainText('December 7, 2026')
   await expect(page.getByText('4× Cumulative Value:',{exact:false})).toHaveCount(0)
   await payment(page)
   await page.getByPlaceholder('Enter redeem code').fill('V1DEC50')
   await page.getByRole('button',{name:'Apply Code',exact:true}).click()
   await expect(page.getByRole('button',{name:'Remove',exact:true})).toHaveCount(0)
   await page.clock.setFixedTime(new Date(active));await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
   await expect(notice).toContainText('Live now')
   await expect(page.getByTestId('v1-cumulative-estimate')).toContainText('$400')
   await apply(page)
   await finish(t,'Upcoming event becomes active at noon, enabling voucher and 4× credit')
  }
  {
   const t=await setup(),{page}=t
   await payment(page);await page.getByRole('button',{name:/Wise/}).click()
   await expect(page.getByTestId('v1-cumulative-estimate')).toContainText('$400')
   await review(page)
   await expect(page.getByTestId('v1-cumulative-estimate')).toContainText('$400')
   await expect(page.getByTestId('v1-cumulative-estimate')).toContainText('December Garuda progress keep their usual listed values')
   await expire(page)
   await expect(page.getByTestId('v1-cumulative-estimate')).toHaveCount(0)
   await expect(page.getByRole('button',{name:'Submit Donation Form',exact:true})).toBeEnabled()
   await finish(t,'4× is automatic without a coupon and ends at noon without blocking regular-price checkout')
  }
  console.log(count+' voucher browser scenarios passed. No live payments, receipts or messages created.')
 }finally{await browser?.close();preview.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
