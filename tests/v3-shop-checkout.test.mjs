import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

function load(path, names, overrides = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export default /gm, 'const app = ')
    .replace(/^export /gm, '')
  const sandbox = {
    Date, Request, Response, File, FormData, btoa, crypto, TextEncoder,
    console: { error() {}, warn() {} },
    Deno: { env: { get: key => key === 'PLAYCROWS_SHOP_MAINTENANCE' ? 'off' : undefined } },
    withSupabase: (_options, handler) => handler,
    fetch: async () => assert.fail('Unexpected payment or notification request'),
    ...overrides,
  }
  vm.runInNewContext(stripTypeScriptTypes(source) + '\nglobalThis.result = { ' + names.join(', ') + ' }', sandbox)
  return sandbox.result
}

const catalogs = ['submit-donation', 'paypal-checkout', 'recover-paypal-payment']
const { V3_GIFT_PACKAGES } = load('../src/v3GiftPackages.ts', ['V3_GIFT_PACKAGES'])
const edgePath = name => '../supabase/edgefunction/' + name + '/index.ts'
const { app } = load(edgePath('submit-donation'), ['app'])

async function submit(pack, overrides = {}, eligible = true, appUnderTest = app) {
  const state = { uploaded: false, purchase: null, rpc: [] }
  const admin = {
    rpc: async (name, args) => {
      state.rpc.push({ name, args })
      assert.equal(name, 'check_v3_shop_package_eligibility')
      return { data: eligible }
    },
    storage: {
      from: () => ({
        upload: async () => { state.uploaded = true; return {} },
      }),
    },
    from(table) {
      assert.notEqual(table, 'events', 'V3 checkout must not load V1 or V2 events')
      const query = {
        select: () => query, eq: () => query, or: () => query, limit: () => query,
        maybeSingle: async () => ({ data: null }),
        insert: row => { state.purchase = row; return query },
        single: async () => ({
          data: { id: 'test-order', reference_code: 'LOCAL-V3', created_at: '2026-12-09T05:00:00Z', status: 'pending', ...state.purchase },
        }),
      }
      return query
    },
  }
  const fields = {
    server: 'v3', playerId: 'test-v3-account', username: 'Test Gunner',
    currency: 'PHP', quotedCurrencyRate: '65', amountMode: 'package',
    amount: pack.amount, selectedPackageId: pack.id, selectedPackageTitle: pack.title,
    selectedPackageAmount: pack.amount, packageQuantity: 1,
    paymentMethod: 'gcash', eventBonusSelections: '{}', ...overrides,
  }
  const body = new FormData()
  for (const [key, value] of Object.entries(fields)) body.set(key, String(value))
  body.set('receipt', new File(['fixture'], 'receipt.png', { type: 'image/png' }))
  const response = await appUnderTest.fetch(new Request('https://local.test/submit', { method: 'POST', body }), { supabaseAdmin: admin })
  return { response, state }
}

test('V3 identifiers, prices and titles agree in storefront, submission, PayPal and recovery', () => {
  assert.equal(V3_GIFT_PACKAGES.length, 12)
  for (const slug of catalogs) {
    const { GIFT_PACKAGES_BY_SERVER } = load(edgePath(slug), ['GIFT_PACKAGES_BY_SERVER'])
    assert.equal(Object.keys(GIFT_PACKAGES_BY_SERVER.v3).length, 12)
    for (const { id, title, amount } of V3_GIFT_PACKAGES) {
      assert.equal(GIFT_PACKAGES_BY_SERVER.v3[id]?.title, title, id + ' ' + slug)
      assert.equal(GIFT_PACKAGES_BY_SERVER.v3[id]?.amount, amount, id + ' ' + slug)
      assert.equal(GIFT_PACKAGES_BY_SERVER.v1[id], undefined)
      assert.equal(GIFT_PACKAGES_BY_SERVER.v2[id], undefined)
    }
  }
})

test('V3 gift packs use the combined gear chest and its case-sensitive image filename', () => {
  const chest = 'Night Crows Gear I/II/III/IV x11 Selection Chest (Bound)'
  for (const [id, quantity] of [['v3-gift-10', 4], ['v3-gift-20', 8], ['v3-starter-50', 600]]) {
    const pack = V3_GIFT_PACKAGES.find(item => item.id === id)
    const gear = pack.rewards.filter(reward => reward.name.startsWith('Night Crows Gear '))
    assert.equal(gear.length, 1, id)
    assert.equal(gear[0].name, chest, id)
    assert.equal(gear[0].quantity, quantity, id)
  }

  const component = readFileSync(new URL('../src/components/GiftPackages.tsx', import.meta.url), 'utf8')
  const image = 'Night Crows Gear x11 Selection Chest (Bound).png'
  assert.ok(component.includes(`'${chest}': '${image}'`))
  assert.ok(readdirSync(new URL('../public/images/', import.meta.url)).includes(image))
})

test('V3 records all official tiers with PHP65 pricing and zero V1 event bundles', async () => {
  for (const pack of V3_GIFT_PACKAGES) {
    const { response, state } = await submit(pack)
    assert.equal(response.status, 201, pack.id + ' ' + await response.text())
    assert.equal(state.purchase.server, 'v3')
    assert.equal(state.purchase.amount, pack.amount * 65)
    assert.equal(state.purchase.cumulative_credit_usd, pack.amount)
    assert.equal(state.purchase.event_bonus_selection_count, 0)
    assert.equal(state.purchase.event_bonus_selections.length, 0)
  }
})

test('receipt submission keeps the Starter rewards selected at checkout and accepts old tier labels', async () => {
  const starter = V3_GIFT_PACKAGES.find(pack => pack.id === 'v3-starter-50')
  for (const updated of [false, true]) {
    const { response, state } = await submit(starter, updated ? { v3StarterGearSelection: 'true' } : {})
    assert.equal(response.status, 201, await response.text())
    assert.equal(state.purchase.v3_starter_gear_selection, updated)
  }
  const tier = V3_GIFT_PACKAGES.find(pack => pack.id === 'v3-diamond-summon-1000')
  const { response, state } = await submit(tier, { selectedPackageTitle: 'V3 Diamond & Summon III' })
  assert.equal(response.status, 201, await response.text())
  assert.equal(state.purchase.selected_package_title, 'V3 Diamond & Summon IV')
})

test('invalid V3 entitlement, price, server and limited tier attempts never upload or create orders', async () => {
  const starter = V3_GIFT_PACKAGES.find(pack => pack.id === 'v3-starter-50')
  const progression = V3_GIFT_PACKAGES.find(pack => pack.id === 'v3-progression-200')
  const attempts = [
    [starter, { server: 'v1' }, true],
    [starter, { selectedPackageAmount: 5 }, true],
    [starter, { promoCode: 'V1DEC50' }, true],
    [progression, { eventBonusSelections: '{"001":2}' }, true],
    [starter, { packageQuantity: 2, amount: 100 }, true],
    [progression, { packageQuantity: 2, amount: 400 }, true],
    [starter, {}, false],
    [progression, {}, false],
  ]
  for (const [pack, fields, eligible] of attempts) {
    const { response, state } = await submit(pack, fields, eligible)
    assert.ok(response.status === 400 || response.status === 409, await response.text())
    assert.equal(state.uploaded, false)
    assert.equal(state.purchase, null)
  }
})

test('V3 welcome pricing applies through the last millisecond and preserves the full credits for every tier', async () => {
  const active = load(edgePath('submit-donation'), ['app'], {
    Date: class extends Date { static now() { return Date.parse('2026-12-10T15:58:59.999Z') } },
  }).app
  for (const [currency, rate] of [['USD', 1], ['PHP', 65], ['GBP', 0.79]]) {
    for (const pack of V3_GIFT_PACKAGES) {
      const { response, state } = await submit(pack, {
        currency, quotedCurrencyRate: rate, promoCode: ' v3welcome10 ',
      }, true, active)
      assert.equal(response.status, 201, await response.text())
      assert.equal(state.purchase.amount, Math.round(pack.amount * rate * 90) / 100)
      assert.equal(state.purchase.discount_percent, 10)
      assert.equal(state.purchase.promo_code, 'V3WELCOME10')
      assert.equal(state.purchase.cumulative_credit_usd, pack.amount)
      assert.equal(state.purchase.event_bonus_selection_count, 0)
    }
  }

  const starter = V3_GIFT_PACKAGES.find(pack => pack.id === 'v3-starter-50')
  const original = await submit(starter, {}, true, active)
  assert.equal(original.response.status, 201)
  assert.equal(original.state.purchase.amount, 3250)
  assert.equal(original.state.purchase.discount_percent, 0)

  const wrongServer = await submit(starter, { server: 'v1', promoCode: 'V3WELCOME10' }, true, active)
  assert.equal(wrongServer.response.status, 400)
  assert.equal(wrongServer.state.uploaded, false)
})

test('V3 welcome offer stays active after the original midnight deadline', async () => {
  const afterOriginalDeadline = load(edgePath('submit-donation'), ['app'], {
    Date: class extends Date { static now() { return Date.parse('2026-12-09T16:00:00Z') } },
  }).app
  const starter = V3_GIFT_PACKAGES.find(pack => pack.id === 'v3-starter-50')
  const { response, state } = await submit(starter, { promoCode: 'V3WELCOME10' }, true, afterOriginalDeadline)
  assert.equal(response.status, 201, await response.text())
  assert.equal(state.purchase.amount, 2925)
  assert.equal(state.purchase.discount_percent, 10)
})

test('expired discounted V3 receipt quotes are stopped before upload or persistence', async () => {
  const expired = load(edgePath('submit-donation'), ['app'], {
    Date: class extends Date { static now() { return Date.parse('2026-12-10T15:59:00Z') } },
  }).app
  const starter = V3_GIFT_PACKAGES.find(pack => pack.id === 'v3-starter-50')
  const { response, state } = await submit(starter, { promoCode: 'V3WELCOME10' }, true, expired)
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'V3_WELCOME_PRICE_CHANGED')
  assert.equal(state.uploaded, false)
  assert.equal(state.purchase, null)

  const regular = await submit(starter, {}, true, expired)
  assert.equal(regular.response.status, 201)
  assert.equal(regular.state.purchase.amount, 3250)
})

