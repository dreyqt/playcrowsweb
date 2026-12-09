import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'

const starter = 'v3-starter-50'
const diamond500 = 'v3-diamond-summon-500'
const diamond1000 = 'v3-diamond-summon-1000'

function load(name, fetch, { env, createClient, now = () => Date.now(), maintenance = false } = {}) {
  const source = readFileSync(new URL('../supabase/edgefunction/' + name + '/index.ts', import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '').replace(/^export default /gm, 'const app = ')
  const context = {
    Request, Response, File, FormData, Date: class extends Date { static now() { return now() } }, crypto, btoa, TextEncoder,
    console: { error() {}, warn() {} }, withSupabase: (_options, handler) => handler,
    Deno: { env: { get: key => key === 'PLAYCROWS_SHOP_MAINTENANCE' ? (maintenance ? undefined : 'off') : env ? env[key] : 'local' } }, fetch, createClient,
  }
  vm.runInNewContext(stripTypeScriptTypes(source) + '\nglobalThis.app = app', context)
  return context.app
}

function request(body, auth = false) {
  return new Request('https://local.test/checkout', {
    method: 'POST', body: JSON.stringify(body),
    headers: auth ? { authorization: 'Bearer local-admin' } : undefined,
  })
}

function order(id, packageId = starter, status = 'APPROVED') {
  const amount = { currency_code: 'USD', value: (packageId === starter ? 50 : 1000).toFixed(2) }
  const title = packageId === starter ? 'Starter Boost Package' : 'V3 Diamond & Summon III'
  const quantity = packageId === diamond500 ? 2 : 1
  const unit = {
    reference_id: packageId,
    custom_id: 'PC|PLAYER|V3|Character',
    description: title + ' ×' + quantity + ' | PlayCrows V3', amount,
  }
  if (status === 'COMPLETED') unit.payments = { captures: [{
    id: 'CAPTURE' + id, status: 'COMPLETED', amount, create_time: '2026-12-08T01:00:00Z',
  }] }
  return { id, status, purchase_units: [unit] }
}

const welcomeTime = Date.parse('2026-12-09T16:00:00Z')
const welcomeEnd = Date.parse('2026-12-10T15:59:00Z')

function applyWelcomePrice(providerOrder) {
  const unit = providerOrder.purchase_units[0]
  unit.invoice_id = 'PC-V3-WELCOME-' + welcomeTime + '-0123abcd'
  unit.amount.value = (Number(unit.amount.value) * 0.9).toFixed(2)
  for (const capture of unit.payments?.captures ?? []) capture.create_time = new Date(welcomeTime).toISOString()
  return providerOrder
}

test('V3 shares the V1 PayPal merchant and puts exact package identity in provider metadata', async () => {
  const body = { action: 'create', server: 'v3', selectedPackageId: diamond500,
    packageQuantity: 2, playerId: 'PLAYER', username: 'Character' }
  let providerCalls = 0
  const unavailable = load('paypal-checkout', () => { providerCalls++; throw new Error('Unexpected API call') }, {
    env: { PAYPAL_CLIENT_ID_V3: 'unused-v3', PAYPAL_CLIENT_SECRET_V3: 'unused-v3-secret' },
  })
  const unavailableResponse = await unavailable.fetch(request(body), { supabaseAdmin: {} })
  assert.equal(unavailableResponse.status, 500)
  assert.match((await unavailableResponse.json()).error, /credentials are not configured/i)
  assert.equal(providerCalls, 0)

  const genericMerchant = { PAYPAL_CLIENT_ID: 'shared', PAYPAL_CLIENT_SECRET: 'shared-secret' }
  for (const { env, auth } of [
    { env: genericMerchant, auth: 'shared:shared-secret' },
    { env: { ...genericMerchant, PAYPAL_CLIENT_ID_V1: 'v1-client', PAYPAL_CLIENT_SECRET_V1: 'v1-secret',
      PAYPAL_CLIENT_ID_V3: 'unused-v3', PAYPAL_CLIENT_SECRET_V3: 'unused-v3-secret' }, auth: 'v1-client:v1-secret' },
  ]) {
    let unit
    const enabled = load('paypal-checkout', async (url, options) => {
      if (url.endsWith('/oauth2/token')) {
        assert.equal(options.headers.Authorization, 'Basic ' + btoa(auth))
        return Response.json({ access_token: 'local' })
      }
      unit = JSON.parse(options.body).purchase_units[0]
      return Response.json({ id: 'ORDERA', status: 'CREATED' })
    }, { env })
    assert.equal((await enabled.fetch(request(body), { supabaseAdmin: {} })).status, 200)
    assert.equal(unit.reference_id, diamond500)
    assert.equal(unit.custom_id, 'PC|PLAYER|V3|Character')
    assert.equal(unit.amount.value, '1000.00')
    assert.equal(unit.description, 'V3 Diamond & Summon III ×2 | PlayCrows V3')
  }
})

test('limited V3 PayPal capture reserves after approval and before exactly one charge', async () => {
  const orders = { ORDERA: order('ORDERA'), ORDERB: order('ORDERB'), EARLY: order('EARLY', starter, 'CREATED') }
  orders.ORDERB.purchase_units[0].reference_id = 'v3-starter-50-gear-selection'
  let heldOrder
  const charged = []
  const client = {
    async rpc(name, args) {
      assert.equal(name, 'reserve_v3_shop_package_paypal')
      assert.equal(args.p_player_id, 'PLAYER')
      assert.equal(args.p_package_id, starter)
      if (heldOrder && heldOrder !== args.p_paypal_order_id) return { error: { message: 'V3_PACKAGE_LIMIT: Already purchased' } }
      heldOrder = args.p_paypal_order_id
      return { error: null }
    },
  }
  const app = load('paypal-checkout', async url => {
    if (url.endsWith('/oauth2/token')) return Response.json({ access_token: 'local' })
    const path = new URL(url).pathname.split('/')
    if (path.at(-1) !== 'capture') return Response.json(orders[path.at(-1)])
    const id = path.at(-2)
    assert.equal(heldOrder, id)
    charged.push(id)
    const referenceId = orders[id].purchase_units[0].reference_id
    orders[id] = order(id, starter, 'COMPLETED')
    orders[id].purchase_units[0].reference_id = referenceId
    return Response.json(orders[id])
  })
  const capture = orderId => app.fetch(request({ action: 'capture', server: 'v3', orderId }), { supabaseAdmin: client })
  const wrongServer = await app.fetch(request({ action: 'capture', server: 'v1', orderId: 'ORDERA' }), { supabaseAdmin: client })
  assert.match((await wrongServer.json()).error, /does not match this PlayCrows server/)
  assert.deepEqual(charged, [])
  assert.equal((await capture('EARLY')).status, 409)
  assert.equal(heldOrder, undefined)
  const responses = await Promise.all(['ORDERA', 'ORDERB'].map(capture))
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409])
  assert.deepEqual(charged, [heldOrder])
  assert.equal((await capture(heldOrder)).status, 200)
  assert.deepEqual(charged, [heldOrder])
})

test('PayPal creates the welcome price during the offer and refuses a new discounted capture at its exact cutoff', async () => {
  let now = welcomeTime
  let created
  let charged = 0
  let providerOrder = applyWelcomePrice(order('ORDERA'))
  const app = load('paypal-checkout', async (url, options) => {
    if (url.endsWith('/oauth2/token')) return Response.json({ access_token: 'local' })
    if (url.endsWith('/capture')) {
      charged++
      return Response.json(applyWelcomePrice(order('ORDERA', starter, 'COMPLETED')))
    }
    if (options.method === 'POST') {
      created = JSON.parse(options.body).purchase_units[0]
      return Response.json({ id: 'ORDERA', status: 'CREATED' })
    }
    return Response.json(providerOrder)
  }, { now: () => now })
  let reserved = 0
  const context = { supabaseAdmin: {
    rpc: async (name) => {
      if (name === 'reserve_v3_shop_package_paypal') reserved++
      return { data: true, error: null }
    },
  }}
  const fetch = body => app.fetch(request({ server: 'v3', ...body }), context)
  const create = (promoCode, v3StarterGearSelection = false) => fetch({
    action: 'create', selectedPackageId: starter, packageQuantity: 1,
    playerId: 'PLAYER', username: 'Character', promoCode, v3StarterGearSelection,
  })
  assert.equal((await create(' v3welcome10 ')).status, 200)
  assert.equal(created.amount.value, '45.00')
  assert.equal(created.invoice_id.split('-')[2], 'WELCOME')
  assert.equal(created.reference_id, starter)
  assert.equal((await create(undefined, true)).status, 200)
  assert.equal(created.reference_id, 'v3-starter-50-gear-selection')
  assert.equal(created.amount.value, '50.00')

  now = welcomeEnd - 1
  assert.equal((await create('V3WELCOME10')).status, 200)
  assert.equal(created.amount.value, '45.00')

  now = welcomeEnd
  const expired = await fetch({ action: 'capture', orderId: 'ORDERA', promoCode: 'V3WELCOME10' })
  assert.equal(expired.status, 409)
  assert.equal((await expired.json()).code, 'V3_WELCOME_PRICE_CHANGED')
  assert.equal(reserved, 0)
  assert.equal(charged, 0)
  assert.equal((await create('V3WELCOME10')).status, 409)
  assert.equal((await create()).status, 200)
  assert.equal(created.amount.value, '50.00')

  providerOrder = applyWelcomePrice(order('ORDERA', starter, 'COMPLETED'))
  const retry = await fetch({ action: 'capture', orderId: 'ORDERA', promoCode: 'V3WELCOME10' })
  assert.equal(retry.status, 200)
  assert.equal((await retry.json()).discountPercent, 10)
  assert.equal(charged, 0)
})

test('recovery of two $500 V3 packages preserves identity instead of recording one $1,000 package', async () => {
  let providerOrder = order('ORDERA', diamond500, 'COMPLETED')
  let stored
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'admin' } } }) },
    from(table) {
      const query = {
        select: () => query, eq: () => query, or: () => query, limit: () => query,
        maybeSingle: async () => ({ data: table === 'admin_users' ? { user_id: 'admin' } : null }),
        insert: row => { stored = row; return query },
        single: async () => ({ data: { id: 'record', reference_code: 'V3-TEST' }, error: null }),
      }
      return query
    },
  }
  const app = load('recover-paypal-payment', async (url, options) => {
    if (url.endsWith('/oauth2/token')) {
      assert.equal(options.headers.Authorization, 'Basic ' + btoa('shared:shared-secret'))
      return Response.json({ access_token: 'local' })
    }
    return Response.json(providerOrder)
  }, { env: { PAYPAL_CLIENT_ID: 'shared', PAYPAL_CLIENT_SECRET: 'shared-secret',
    SUPABASE_URL: 'https://local.test', SUPABASE_ANON_KEY: 'mock-anon-key', SUPABASE_SERVICE_ROLE_KEY: 'mock-service-key' },
    createClient: () => client, now: () => welcomeEnd })
  const recover = (server = 'v3') => app.fetch(request({ server, paypalId: 'ORDERA' }, true))
  assert.equal((await recover('v1')).status, 409)
  assert.equal(stored, undefined)
  const response = await recover()
  assert.equal(response.status, 200, await response.text())
  assert.equal(stored.server, 'v3')
  assert.equal(stored.package_quantity, 2)
  assert.equal(stored.selected_package_id, diamond500)
  assert.equal(stored.cumulative_credit_usd, 1000)
  providerOrder = applyWelcomePrice(order('ORDERA', diamond500, 'COMPLETED'))
  assert.equal((await recover()).status, 200)
  assert.equal(stored.amount, 900)
  assert.equal(stored.discount_percent, 10)
  assert.equal(stored.promo_code, 'V3WELCOME10')
  assert.equal(stored.cumulative_credit_usd, 1000)
  stored = undefined
  providerOrder.purchase_units[0].reference_id = diamond1000
  assert.equal((await recover()).status, 422)
  assert.equal(stored, undefined)
  providerOrder = order('ORDERA', starter, 'COMPLETED')
  providerOrder.purchase_units[0].reference_id = 'v3-starter-50-gear-selection'
  assert.equal((await recover()).status, 200)
  assert.equal(stored.selected_package_id, starter)
  assert.equal(stored.v3_starter_gear_selection, true)
})

test('completed V3 payment may be submitted only against its captured server, package and quantity', async () => {
  let providerOrder = applyWelcomePrice(order('ORDERA', diamond500, 'COMPLETED'))
  const submitted = []
  const client = {
    from(table) {
      assert.ok(['submission_blocks', 'donations'].includes(table), table + ' was not expected')
      const query = {
        select: () => query, eq: () => query, or: () => query, limit: () => query,
        maybeSingle: async () => ({ data: null }),
        insert: row => { submitted.push(row); return query },
        single: async () => ({ data: { id: 'record', reference_code: 'V3-TEST', created_at: '2026-12-08T01:00:00Z' } }),
      }
      return query
    },
  }
  const app = load('submit-donation', async (url, options) => {
    if (url.endsWith('/oauth2/token')) {
      assert.equal(options.headers.Authorization, 'Basic ' + btoa('v1-client:v1-secret'))
      return Response.json({ access_token: 'local' })
    }
    return Response.json(providerOrder)
  }, { env: { PAYPAL_CLIENT_ID_V1: 'v1-client', PAYPAL_CLIENT_SECRET_V1: 'v1-secret' }, now: () => welcomeEnd })
  const submit = (packageId, price, quantity) => {
    const form = new FormData()
    for (const [key, value] of Object.entries({
      server: 'v3', playerId: 'PLAYER', username: 'Character', currency: 'USD', amount: price * quantity,
      amountMode: 'package', selectedPackageId: packageId, selectedPackageTitle: 'V3 Diamond & Summon III',
      selectedPackageAmount: price, packageQuantity: quantity, paymentMethod: 'paypal',
      paypalOrderId: 'ORDERA', paypalCaptureId: 'CAPTUREORDERA', paypalPaymentStatus: 'COMPLETED',
      eventBonusSelections: '{}',
    })) form.set(key, String(value))
    return app.fetch(new Request('https://local.test/submit', { method: 'POST', body: form }), { supabaseAdmin: client })
  }
  assert.equal((await submit(diamond1000, 1000, 1)).status, 400)
  assert.equal(submitted.length, 0)
  const verified = await submit(diamond500, 500, 2)
  assert.equal(verified.status, 201, await verified.text())
  assert.equal(submitted[0].payment_verified_at, new Date(welcomeTime).toISOString())
  assert.equal(submitted[0].event_bonus_selection_count, 0)
  assert.equal(submitted[0].server, 'v3')
  assert.equal(submitted[0].amount, 900)
  assert.equal(submitted[0].discount_percent, 10)
  assert.equal(submitted[0].promo_code, 'V3WELCOME10')
  assert.equal(submitted[0].cumulative_credit_usd, 1000)
  providerOrder = order('ORDERA', diamond1000, 'COMPLETED')
  assert.equal((await submit(diamond1000, 1000, 1)).status, 201)
  assert.equal(submitted[1].selected_package_title, 'V3 Diamond & Summon IV')
})

test('maintenance stops new PayPal orders, charges and receipt submissions', async () => {
  const noProviderCalls = () => assert.fail('A new payment must never reach PayPal')
  const checkout = load('paypal-checkout', noProviderCalls, { maintenance: true })
  const context = { supabaseAdmin: {} }
  for (const server of ['v1', 'v2', 'v3']) {
    const response = await checkout.fetch(request({ action: 'create', server }), context)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).code, 'SHOP_MAINTENANCE')
  }

  let providerOrder = order('ORDERA')
  const capture = load('paypal-checkout', async (url, options) => {
    if (url.endsWith('/oauth2/token')) return Response.json({ access_token: 'local' })
    assert.notEqual(options.method, 'POST', 'A new capture must never reach PayPal')
    return Response.json(providerOrder)
  }, { maintenance: true })
  const completeOrder = () => capture.fetch(request({ action: 'capture', server: 'v3', orderId: 'ORDERA' }), context)
  assert.equal((await completeOrder()).status, 503)
  providerOrder = order('ORDERA', starter, 'COMPLETED')
  const alreadyPaid = await completeOrder()
  assert.equal(alreadyPaid.status, 200)
  assert.equal((await alreadyPaid.json()).captureId, 'CAPTUREORDERA')

  const submit = load('submit-donation', noProviderCalls, { maintenance: true })
  for (const method of ['gcash', 'wise', 'bybit']) {
    const form = new FormData()
    form.set('paymentMethod', method)
    const response = await submit.fetch(new Request('https://local.test/submit', { method: 'POST', body: form }), context)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).code, 'SHOP_MAINTENANCE')
  }
})
