import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
    Deno: { env: { get: () => undefined } },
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

async function submit(pack, overrides = {}, eligible = true) {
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
  const response = await app.fetch(new Request('https://local.test/submit', { method: 'POST', body }), { supabaseAdmin: admin })
  return { response, state }
}

test('V3 identifiers, prices and titles agree in storefront, submission, PayPal and recovery', () => {
  assert.equal(V3_GIFT_PACKAGES.length, 10)
  for (const slug of catalogs) {
    const { GIFT_PACKAGES_BY_SERVER } = load(edgePath(slug), ['GIFT_PACKAGES_BY_SERVER'])
    assert.equal(Object.keys(GIFT_PACKAGES_BY_SERVER.v3).length, 10)
    for (const { id, title, amount } of V3_GIFT_PACKAGES) {
      assert.equal(GIFT_PACKAGES_BY_SERVER.v3[id]?.title, title, id + ' ' + slug)
      assert.equal(GIFT_PACKAGES_BY_SERVER.v3[id]?.amount, amount, id + ' ' + slug)
      assert.equal(GIFT_PACKAGES_BY_SERVER.v1[id], undefined)
      assert.equal(GIFT_PACKAGES_BY_SERVER.v2[id], undefined)
    }
  }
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

