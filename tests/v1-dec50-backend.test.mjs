import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

// Execute the real handlers against isolated provider/database fixtures only.
function load(name, names = ['app'], overrides = {}) {
  const source = readFileSync(new URL(`../supabase/edgefunction/${name}/index.ts`, import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '').replace(/^export default /gm, 'const app = ')
  const sandbox = { Date, Request, Response, File, FormData, btoa, crypto, TextEncoder,
    console: { error() {}, warn() {}, log() {} }, Deno: { env: { get: key => key === 'PLAYCROWS_SHOP_MAINTENANCE' ? 'off' : 'local-test' } },
    withSupabase: (_options, handler) => handler,
    fetch: async () => assert.fail('Unexpected external request'), ...overrides }
  vm.runInNewContext(stripTypeScriptTypes(source) + `\nglobalThis.result = { ${names.join(',')} }`, sandbox)
  return sandbox.result
}
const tiers = [50, 100, 200, 500, 1000]
const plain = value => JSON.parse(JSON.stringify(value))
const request = body => new Request('https://local.test/checkout', { method: 'POST', body: JSON.stringify(body) })
function order({ server = 'v1', amount = 50, quantity = 1, title = 'DECEMBER PACKAGE', completed = true } = {}) {
  const payment = { currency_code: 'USD', value: (amount * quantity).toFixed(2) }
  return { id: 'ORDER123', status: completed ? 'COMPLETED' : 'APPROVED', purchase_units: [{
    custom_id: `PC|PLAYER|${server.toUpperCase()}|Character`,
    description: `${title} ×${quantity} | PlayCrows ${server.toUpperCase()}`, amount: payment,
    ...(completed ? { payments: { captures: [{ id: 'CAPTURE123', status: 'COMPLETED',
      create_time: '2026-11-06T00:00:00Z', amount: payment }] } } : {}),
  }] }
}
function provider(orderValue, calls = []) {
  return async (url, options = {}) => {
    calls.push({ url: String(url), ...options })
    if (String(url).endsWith('/oauth2/token')) return Response.json({ access_token: 'local-token' })
    return Response.json(orderValue)
  }
}
function client(capture = {}, afterUpload = () => {}) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'admin' } } }) },
    rpc: async () => assert.fail('December packages must not reserve a Boosting tier'),
    storage: { from: () => ({ remove: async paths => { capture.removed = paths; return {} }, upload: async () => { capture.uploaded = true; afterUpload(); return {} } }) },
    from(table) {
      let orders = 0
      const query = {
        select() { return query }, eq() { return query }, or() { return query }, limit() { return query },
        maybeSingle: async () => ({ data: table === 'admin_users' ? { user_id: 'admin' } : null }),
        order() { return ++orders === 2 ? Promise.resolve({ data: [{ event_number: '001', title: 'Event', rewards: ['Reward'] }] }) : query },
        insert(row) { capture.row = row; return query },
        single: async () => ({ data: { id: 'record', reference_code: 'REF', created_at: '2026-11-06', status: 'pending', ...capture.row } }),
      }
      return query
    },
  }
}
async function submit(amount, quantity, currency = 'USD', overrides = {}, providerOrder, time = '2026-12-06T12:00:00+08:00', uploadTime) {
  const capture = {}, calls = []
  const { app } = load('submit-donation', ['app'], {
    Date: class extends Date { static now() { return Date.parse(time) } },
    Deno: { env: { get: key => key === 'PLAYCROWS_SHOP_MAINTENANCE' ? 'off' : key.startsWith('PAYPAL_') ? 'local-test' : undefined } },
    ...(providerOrder ? { fetch: provider(providerOrder, calls) } : {}),
  })
  const entitlement = Math.floor(amount * quantity / 100)
  const values = { server: 'v1', playerId: 'PLAYER', username: 'Character', currency, quotedCurrencyRate: ({USD:1,PHP:65,GBP:0.79}[currency]), amount: amount * quantity,
    amountMode: 'package', selectedPackageId: `december-supply-${amount}`, selectedPackageTitle: 'DECEMBER PACKAGE',
    selectedPackageAmount: amount, packageQuantity: quantity, paymentMethod: 'gcash',
    eventBonusSelections: JSON.stringify(entitlement ? { '001': entitlement } : {}),
    cumulativeCreditUsd: '9999999', boostingBonusRewards: '[{"name":"spoof","quantity":999}]', ...overrides }
  const form = new FormData()
  for (const [key, value] of Object.entries(values)) form.set(key, String(value))
  if (values.paymentMethod !== 'paypal') form.set('receipt', new File(['local receipt'], 'receipt.png', { type: 'image/png' }))
  const response = await app.fetch(new Request('https://local.test/submit', { method: 'POST', body: form }), { supabaseAdmin: client(capture, () => { if (uploadTime) time = uploadTime }) })
  return { response, capture, calls }
}

test('V1DEC50 gives exactly 50% off all December tiers, quantities, currencies and displayed non-PayPal methods',async()=>{
  for(const paymentMethod of ['gcash','wise','bybit']) for(const amount of tiers) for(const currency of ['USD','PHP','GBP']) {
    const {response,capture}=await submit(amount,2,currency,{paymentMethod,promoCode:' v1dec50 '})
    assert.equal(response.status,201,await response.text())
    assert.equal(capture.row.amount,Math.round(amount*({USD:1,PHP:65,GBP:0.79}[currency])*100)/100)
    assert.equal(capture.row.promo_code,'V1DEC50')
    assert.equal(capture.row.discount_percent,50)
    assert.equal(capture.row.selected_package_amount,amount)
    assert.equal(capture.row.cumulative_credit_usd,amount*2*4,'4× credit uses full package value')
    assert.equal(capture.row.event_bonus_selection_count,amount*2/100,'Bonus selection uses full list price')
  }
})

test('voucher also discounts ordinary currency packages with the same trusted package rules',async()=>{
  const {response,capture}=await submit(50,1,'USD',{promoCode:'V1DEC50',selectedPackageId:'currency-50',selectedPackageTitle:'Diamond Package'})
  assert.equal(response.status,201,await response.text())
  assert.equal(capture.row.amount,25)
  assert.equal(capture.row.cumulative_credit_usd,200)
})

test('voucher starts at noon Dec6 and expires exactly noon Dec7 GMT+8',async()=>{
  for(const [time,valid] of [['2026-12-06T11:59:59.999+08:00',false],['2026-12-06T12:00:00+08:00',true],['2026-12-07T11:59:59.999+08:00',true],['2026-12-07T12:00:00+08:00',false]]) {
    const {response,capture}=await submit(50,1,'USD',{promoCode:'V1DEC50'},undefined,time)
    assert.equal(response.status,valid?201:400,await response.text())
    assert.equal(Boolean(capture.uploaded),valid)
    assert.equal(Boolean(capture.row),valid)
  }
})

test('PayPal cannot use V1DEC50 even with a completed payment flag or trusted package metadata',async()=>{
  for(const paymentMethod of ['paypal','PAYPAL']) {
    const {response,capture,calls}=await submit(50,1,'USD',{paymentMethod,promoCode:'V1DEC50',paypalOrderId:'ORDER123',paypalCaptureId:'CAPTURE123',paypalPaymentStatus:'COMPLETED'},order())
    assert.equal(response.status,400)
    assert.match((await response.json()).error,/not available with PayPal/)
    assert.equal(capture.row,undefined);assert.equal(capture.uploaded,undefined);assert.deepEqual(calls,[])
  }
})

test('PayPal create and capture endpoints reject the new code before any provider request',async()=>{
  const {app}=load('paypal-checkout')
  for(const action of ['create','capture']) {
    const response=await app.fetch(request({action,server:'v1',selectedPackageId:'december-supply-50',packageQuantity:1,playerId:'PLAYER',username:'Character',promoCode:'V1DEC50',orderId:'ORDER123'}),{supabaseAdmin:client()})
    // Existing create-order validation reports thrown errors as 500; capture
    // reports 400. Both must reject before any mocked provider can be called.
    assert.equal(response.status,action==='create'?500:400)
    assert.match((await response.json()).error,/Invalid redeem code/)
  }
})

test('V1 voucher cannot be used for legacy V2, unsupported methods or modified package prices',async()=>{
  for(const overrides of [{server:'v2',selectedPackageId:'currency-50',selectedPackageTitle:'Diamond Package'},
    {server:'v2',paymentMethod:'paypal',selectedPackageId:'currency-50',selectedPackageTitle:'Diamond Package'},
    {paymentMethod:'invalid'},{amount:25},{selectedPackageAmount:25},{selectedPackageTitle:'Altered'},{promoCode:'V1DEC500'}]) {
    const {response,capture}=await submit(50,1,'USD',{promoCode:'V1DEC50',...overrides})
    assert.equal(response.status,400)
    assert.equal(capture.row,undefined);assert.equal(capture.uploaded,undefined)
  }
})

test('no-code checkout stays full price during and after the sale',async()=>{
  for(const time of ['2026-12-06T12:00:00+08:00','2026-12-07T12:00:00+08:00']) {
    const {response,capture}=await submit(200,2,'USD',{},undefined,time)
    assert.equal(response.status,201,await response.text())
    assert.equal(capture.row.amount,400)
    assert.equal(capture.row.discount_percent,0)
    assert.equal(capture.row.promo_code,null)
  }
})

test('legacy non-PayPal methods are eligible and unsupported methods cannot bypass the server rule',()=>{
  const {getV1VoucherError}=load('submit-donation',['getV1VoucherError'])
  const now=Date.parse('2026-12-06T12:00:00+08:00')
  for(const method of ['gcash','wise','bybit','paddle'])assert.equal(getV1VoucherError('v1',method,now),null)
  assert.match(getV1VoucherError('v1','paypal',now),/PayPal/)
  assert.match(getV1VoucherError('v2','gcash',now),/V1 only/)
  assert.match(getV1VoucherError('v1','unknown',now),/Invalid payment method/)
})


test('all V1 packages automatically earn 4× listed cumulative credit; coupon and price do not control it', async()=>{
  for (const method of ['gcash','wise','bybit']) for (const promoCode of ['', 'V1DEC50']) {
    const {response,capture}=await submit(100,2,'USD',{paymentMethod:method,promoCode})
    assert.equal(response.status,201,await response.text())
    assert.equal(capture.row.cumulative_credit_usd,800)
    assert.equal(capture.row.amount,promoCode?100:200)
    assert.equal(capture.row.selected_package_amount,100)
    assert.equal(capture.row.event_bonus_selection_count,2)
    assert.deepEqual(plain(capture.row.boosting_bonus_rewards),[])
    assert.equal(capture.row.created_at,'2026-12-06T04:00:00.000Z')
  }
})

test('PayPal pays regular price and earns 4× according to verified capture time, including late submission and recovery',async()=>{
  for(const captureTime of ['2026-12-06T03:59:59.999Z','2026-12-06T04:00:00Z','2026-12-07T03:59:59.999Z','2026-12-07T04:00:00Z']) {
    const paidOrder=order({amount:100,quantity:2})
    paidOrder.purchase_units[0].payments.captures[0].create_time=captureTime
    const multiplier=Date.parse(captureTime)>=Date.parse('2026-12-06T04:00Z')&&Date.parse(captureTime)<Date.parse('2026-12-07T04:00Z')?4:1
    const {response,capture}=await submit(100,2,'USD',{paymentMethod:'paypal',paypalOrderId:'ORDER123',paypalCaptureId:'CAPTURE123',paypalPaymentStatus:'COMPLETED'},paidOrder,'2026-12-08T12:00:00+08:00')
    assert.equal(response.status,201,await response.text())
    assert.equal(capture.row.amount,200)
    assert.equal(capture.row.cumulative_credit_usd,200*multiplier)
    assert.equal(capture.row.promo_code,null)
    assert.equal(capture.row.payment_verified_at,new Date(captureTime).toISOString())
    const recovered={}
    const {app}=load('recover-paypal-payment',['app'],{createClient:()=>client(recovered),fetch:provider(paidOrder)})
    const result=await app.fetch(new Request('https://local.test/recover',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({server:'v1',paypalId:'ORDER123'})}))
    assert.equal(result.status,200,await result.text())
    assert.equal(recovered.row.cumulative_credit_usd,200*multiplier)
    assert.equal(recovered.row.amount,200)
  }
})

test('credit boundary excludes pre-event and expired submissions; legacy V2 and item quantities are unchanged',()=>{
  for(const slug of ['submit-donation','recover-paypal-payment']) {
    const {getCumulativeCreditUsd,getBoostingBonusRewards}=load(slug,['getCumulativeCreditUsd','getBoostingBonusRewards'])
    for(const [time,multiplier] of [['2026-12-06T03:59:59.999Z',1],['2026-12-06T04:00:00Z',4],['2026-12-07T03:59:59.999Z',4],['2026-12-07T04:00:00Z',1]]) {
      for(const id of ['boosting-500','december-supply-500','currency-500','support-500']) {
        assert.equal(getCumulativeCreditUsd('v1',id,500,3,Date.parse(time)),1500*multiplier)
        assert.equal(getCumulativeCreditUsd('v2',id,500,3,Date.parse(time)),id==='boosting-500'?3000:1500)
      }
    }
    assert.deepEqual(plain(getBoostingBonusRewards('boosting-500',1)).map(r=>r.quantity),[4,4])
    assert.deepEqual(plain(getBoostingBonusRewards('december-supply-500',1)),[])
  }
})

test('expiry during receipt upload cleans up the receipt and creates no discounted order',async()=>{
  const {response,capture}=await submit(50,1,'USD',{promoCode:'V1DEC50'},undefined,'2026-12-07T11:59:59.999+08:00','2026-12-07T12:00:00+08:00')
  assert.equal(response.status,400)
  assert.match((await response.json()).error,/expired/)
  assert.equal(capture.uploaded,true)
  assert.equal(capture.removed.length,1)
  assert.equal(capture.row,undefined)
})


test('stale, missing and invalid PHP quotes cannot create orders or upload receipts',async()=>{
  for(const quotedCurrencyRate of ['', '60', '0', 'NaN', 'Infinity', '65PHP']) {
    const {response,capture}=await submit(100,1,'PHP',{quotedCurrencyRate,promoCode:'V1DEC50'})
    assert.equal(response.status,409)
    assert.equal((await response.json()).code,'CURRENCY_RATE_CHANGED')
    assert.equal(capture.uploaded,undefined)
    assert.equal(capture.row,undefined)
  }
  for(const [promoCode,expected] of [['',6500],['V1DEC50',3250]]) {
    const {response,capture}=await submit(100,1,'PHP',{quotedCurrencyRate:'65',promoCode})
    assert.equal(response.status,201,await response.text())
    assert.equal(capture.row.amount,expected)
    assert.equal(capture.row.cumulative_credit_usd,400)
  }
})
