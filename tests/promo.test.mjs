import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const LAST_VALID_TIME = '2026-09-27T23:59:59.999+08:00'
const EXPIRED_TIME = '2026-09-28T00:00:00.000+08:00'

// Run the actual source with only the external Supabase/PayPal environment mocked.
// No dependencies, live credentials or network requests are needed.
function loadSource(path, names, overrides = {}) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export default /gm, 'const app = ')
    .replace(/^export /gm, '')
  const sandbox = {
    Date, Request, Response, btoa, crypto,
    console: { error() {}, warn() {}, log() {} },
    Deno: { env: { get: key => key === 'PLAYCROWS_SHOP_MAINTENANCE' ? 'off' : 'test-value' } },
    withSupabase: (_config, handler) => handler,
    ...overrides,
  }
  vm.runInNewContext(stripTypeScriptTypes(source) + `\nglobalThis.result = { ${names.join(', ')} };`, sandbox)
  return sandbox.result
}

function clockAt(iso) {
  return class extends Date { static now() { return Date.parse(iso) } }
}

function capturedOrder(time) {
  return {
    id: 'ORDER123', status: 'COMPLETED',
    purchase_units: [{
      custom_id: 'PC|PLAYER|V1|CHARACTER',
      description: 'Diamond Package ×1 | PlayCrows V1',
      payments: { captures: [{
        id: 'CAPTURE123', status: 'COMPLETED', create_time: time,
        amount: { currency_code: 'USD', value: '450.00' },
      }] },
    }],
  }
}

function paypalFetch(order) {
  return async url => Response.json(String(url).endsWith('/v1/oauth2/token')
    ? { access_token: 'test-token' }
    : order)
}

test('V1DEC50 is active only in V1 during the noon-to-noon December 6–7 GMT+8 promotion', () => {
  const { isEarlyPromoActive, EARLY_PROMO_CODE, EARLY_PROMO_DISCOUNT_PERCENT } = loadSource('src/promo.ts', ['isEarlyPromoActive','EARLY_PROMO_CODE','EARLY_PROMO_DISCOUNT_PERCENT'])
  assert.equal(EARLY_PROMO_CODE,'V1DEC50')
  assert.equal(EARLY_PROMO_DISCOUNT_PERCENT,50)
  for(const [time,active] of [['2026-12-06T11:59:59.999+08:00',false],['2026-12-06T12:00:00+08:00',true],['2026-12-07T11:59:59.999+08:00',true],['2026-12-07T12:00:00+08:00',false]]) {
    assert.equal(isEarlyPromoActive('v1',new Date(time)),active,time)
    assert.equal(isEarlyPromoActive('v2',new Date(time)),false)
    assert.equal(isEarlyPromoActive('invalid',new Date(time)),false)
  }
})

test('current frontend deadline matches the new voucher and preserves historical PayPal deadlines', () => {
  const frontend=loadSource('src/promo.ts',['EARLY_PROMO_START_ISO','EARLY_PROMO_END_ISO','EARLY_PROMO_END_DISPLAY'])
  const edge=loadSource('supabase/edgefunction/submit-donation/index.ts',['V1_VOUCHER_START_TIMESTAMP','V1_VOUCHER_END_TIMESTAMP'])
  assert.equal(Date.parse(frontend.EARLY_PROMO_START_ISO),edge.V1_VOUCHER_START_TIMESTAMP)
  assert.equal(Date.parse(frontend.EARLY_PROMO_END_ISO),edge.V1_VOUCHER_END_TIMESTAMP)
  assert.equal(edge.V1_VOUCHER_END_TIMESTAMP-edge.V1_VOUCHER_START_TIMESTAMP,86400000)
  assert.equal(edge.V1_VOUCHER_END_TIMESTAMP,Date.parse('2026-12-07T12:00:00+08:00'))
  assert.match(frontend.EARLY_PROMO_END_DISPLAY,/December 7, 2026/)
  assert.match(frontend.EARLY_PROMO_END_DISPLAY,/12:00 noon/)
  for(const name of ['paypal-checkout','submit-donation','recover-paypal-payment']) {
    const old=loadSource(`supabase/edgefunction/${name}/index.ts`,['EARLY_PROMO_CODE','EARLY_PROMO_DISCOUNT_PERCENT','EARLY_PROMO_END_TIMESTAMP'])
    assert.equal(old.EARLY_PROMO_CODE,'WEEKEND10')
    assert.equal(old.EARLY_PROMO_DISCOUNT_PERCENT,10)
    assert.equal(old.EARLY_PROMO_END_TIMESTAMP,Date.parse(EXPIRED_TIME))
  }
})

test('front-end discount math covers all currencies and payment eligibility excludes PayPal', () => {
  const { CURRENCY_META }=loadSource('src/constants.ts',['CURRENCY_META'])
  const promo=loadSource('src/promo.ts',['getDiscountedPackageAmount','isPromoPaymentEligible','normalizePromoCode'],{CURRENCY_META})
  assert.equal(promo.normalizePromoCode(' v1dec50 '),'V1DEC50')
  for(const [currency,rate] of [['USD',1],['PHP',65],['GBP',0.79]])
    assert.equal(promo.getDiscountedPackageAmount(1000,currency,3),1500*rate)
  for(const method of ['gcash','wise','bybit']) assert.equal(promo.isPromoPaymentEligible(method),true,method)
  for(const method of ['paypal','invalid']) assert.equal(promo.isPromoPaymentEligible(method),false,method)
})

test('PayPal prices $500 at $450 up to the last millisecond and rejects the code at midnight', () => {
  for (const server of ['v1', 'v2']) {
    const active = loadSource('supabase/edgefunction/paypal-checkout/index.ts', ['calculateAmount'], { Date: clockAt(LAST_VALID_TIME) })
    assert.equal(active.calculateAmount(server, { amount: 500 }, 1, 'WEEKEND10'), 450)
    const expired = loadSource('supabase/edgefunction/paypal-checkout/index.ts', ['calculateAmount'], { Date: clockAt(EXPIRED_TIME) })
    assert.throws(() => expired.calculateAmount(server, { amount: 500 }, 1, 'WEEKEND10'), /expired/)
    assert.equal(expired.calculateAmount(server, { amount: 500 }, 1, ''), 500)
  }
})

test('PayPal capture rejects an expired discounted order before any payment API request', async () => {
  const { app } = loadSource('supabase/edgefunction/paypal-checkout/index.ts', ['app'], {
    Date: clockAt(EXPIRED_TIME),
    fetch: async () => assert.fail('An expired promo must not charge the buyer'),
  })
  const response = await app.fetch(new Request('https://example.test/checkout', {
    method: 'POST', body: JSON.stringify({ action: 'capture', server: 'v1', orderId: 'ORDER123', promoCode: 'WEEKEND10' }),
  }))
  assert.equal(response.status, 409)
  assert.match((await response.json()).error, /expired/)
})

test('submission honors a timely PayPal capture after expiry but rejects a late or unverified capture date', async () => {
  for (const time of [LAST_VALID_TIME, EXPIRED_TIME, 'invalid', undefined]) {
    const { verifyPayPalOrder } = loadSource('supabase/edgefunction/submit-donation/index.ts', ['verifyPayPalOrder'], {
      Date: clockAt('2026-09-29T00:00:00+08:00'), fetch: paypalFetch(capturedOrder(time)),
    })
    const promise = verifyPayPalOrder({
      server: 'v1', orderId: 'ORDER123', captureId: 'CAPTURE123', playerId: 'PLAYER',
      username: 'CHARACTER', expectedAmountUsd: 450, promoCode: 'WEEKEND10',
      selectedPackageId: 'currency-500', selectedPackageTitle: 'Diamond Package', packageQuantity: 1,
    })
    if (time === LAST_VALID_TIME) await assert.doesNotReject(promise)
    else await assert.rejects(promise, /promotion had already ended/)
  }
})

test('admin recovery uses capture time, allowing later recovery only for a timely promo payment', async () => {
  for (const time of [LAST_VALID_TIME, EXPIRED_TIME, undefined]) {
    let inserted = false
    const client = {
      auth: { getUser: async () => ({ data: { user: { id: 'admin' } } }) },
      from(table) {
        const query = {
          select() { return query }, eq() { return query }, or() { return query }, limit() { return query },
          maybeSingle: async () => ({ data: table === 'admin_users' ? { user_id: 'admin' } : null }),
          insert() { inserted = true; return query },
          single: async () => ({ data: { id: 'donation', reference_code: 'REF123' } }),
        }
        return query
      },
    }
    const { app } = loadSource('supabase/edgefunction/recover-paypal-payment/index.ts', ['app'], {
      Date: clockAt('2026-09-29T00:00:00+08:00'), fetch: paypalFetch(capturedOrder(time)),
      createClient: () => client,
    })
    const response = await app.fetch(new Request('https://example.test/recover', {
      method: 'POST', headers: { authorization: 'Bearer test-token' },
      body: JSON.stringify({ server: 'v1', paypalId: 'ORDER123' }),
    }))
    assert.equal(response.status, time === LAST_VALID_TIME ? 200 : 422)
    assert.equal(inserted, time === LAST_VALID_TIME)
  }
})


test('event announcement and credit estimate switch at the noon boundaries for all V1 methods',()=>{
  const {getV1EventPhase,getEventCumulativeValue}=loadSource('src/promo.ts',['getV1EventPhase','getEventCumulativeValue'])
  for(const [time,phase,multiplier] of [['2026-12-06T11:59:59.999+08:00','upcoming',1],['2026-12-06T12:00:00+08:00','active',4],['2026-12-07T11:59:59.999+08:00','active',4],['2026-12-07T12:00:00+08:00','ended',1]]) {
    assert.equal(getV1EventPhase('v1',new Date(time)),phase)
    assert.equal(getV1EventPhase('v2',new Date(time)),'ended')
    assert.equal(getEventCumulativeValue('v1',100,3,'december-supply',new Date(time)),300*multiplier)
    assert.equal(getEventCumulativeValue('v2',100,3,'boosting',new Date(time)),600)
  }
})
