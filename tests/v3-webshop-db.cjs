const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const path = require('node:path')
const { before, after, test } = require('node:test')
const { PGlite } = require('@electric-sql/pglite')

const db = new PGlite()
const migrations = path.join(__dirname, '../supabase/migrations')
const migration = readdirSync(migrations).find(file => file.endsWith('_v3_webshop.sql'))
const starter = 'v3-starter-50'
const progression = 'v3-progression-200'

async function purchase(player, overrides = {}) {
  const values = {
    player_id: player, server: 'v3', selected_package_id: starter, package_quantity: 1,
    selected_package_title: 'Starter Boost Package', selected_package_amount: 50,
    currency: 'USD', amount: 50, ...overrides,
  }
  const fields = Object.keys(values)
  const params = fields.map((_, i) => '$' + (i + 1))
  return (await db.query(
    'insert into public.donations(' + fields.join(',') + ') values(' + params.join(',') + ') returning *',
    Object.values(values),
  )).rows[0]
}

async function eligible(player, packageId = starter, paypalOrderId = null) {
  const { rows } = await db.query(
    'select public.check_v3_shop_package_eligibility($1,$2,$3) as eligible',
    [player, packageId, paypalOrderId],
  )
  return rows[0].eligible
}

async function reserve(player, paypalOrderId, packageId = starter) {
  return db.query('select public.reserve_v3_shop_package_paypal($1,$2,$3)', [player, packageId, paypalOrderId])
}

function completedPayPal(order) {
  return {
    payment_method: 'paypal', paypal_order_id: order, paypal_capture_id: 'CAPTURE' + order,
    paypal_payment_status: 'COMPLETED', payment_verified_at: new Date().toISOString(),
  }
}

before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.donations (
      id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
      player_id text not null, server text not null,
      constraint donations_server_check check (server in ('v1', 'v2')),
      selected_package_id text, selected_package_title text, selected_package_amount numeric,
      package_quantity integer, status text default 'pending',
      amount numeric, currency text, payment_method text default 'gcash',
      payment_verified_at timestamptz, fulfillment_status text default 'not_delivered',
      paypal_order_id text, paypal_capture_id text unique, paypal_payment_status text
    );
    create function public.normalize_playcrows_player_id(value text) returns text
    language sql immutable strict as $$select lower(regexp_replace(trim(value), '[[:space:]]+', '', 'g'))$$;`)
  for (const filename of ['20261015_boosting_packages.sql', '20261016_v1_boosting_purchase_limit.sql', '20261207091409_php_usd_rate_65.sql']) {
    await db.exec(readFileSync(path.join(migrations, filename), 'utf8'))
  }
  await db.exec(readFileSync(path.join(migrations, migration), 'utf8'))
})

after(async () => db.close())

test('V3 once-per-account limits use normalized Login ID and are independent by tier', async () => {
  await assert.rejects(purchase('Quantity', { package_quantity: 2 }), /V3_PACKAGE_LIMIT/)
  assert.equal(await eligible('Quantity'), true)
  await purchase('Dupe Player')
  await assert.rejects(purchase(' DUPe  PLAYER '), /V3_PACKAGE_LIMIT/)
  await purchase('dupeplayer', {
    selected_package_id: progression, selected_package_title: 'Additional Progression Support',
    selected_package_amount: 200, amount: 200,
  })
  assert.equal(await eligible('dupeplayer', starter), false)
  assert.equal(await eligible('dupeplayer', progression), false)
  assert.equal(await eligible('dupeplayer', 'v3-diamond-summon-100'), false)
  assert.equal(await eligible('   '), false)
})

test('unpaid rejection releases a hold without permitting the prior order to take a new claim', async () => {
  const original = await purchase('Reject')
  await db.query("update public.donations set status = 'rejected' where id = $1", [original.id])
  assert.equal(await eligible('Reject'), true)
  await purchase('Reject')
  await assert.rejects(db.query("update public.donations set status = 'approved' where id = $1", [original.id]), /V3_PACKAGE_LIMIT/)
})

test('verification or delivery consumes a purchase after later rejection and deletion', async () => {
  for (const [player, state] of [
    ['Verified', { payment_verified_at: '2026-12-09T04:00:00Z' }],
    ['Delivered', { fulfillment_status: 'delivered' }],
    ['Approved', { status: 'approved' }],
  ]) {
    const order = await purchase(player, state)
    await db.query(`update public.donations set status = 'rejected',
      payment_verified_at = null, fulfillment_status = 'not_delivered' where id = $1`, [order.id])
    await db.query('delete from public.donations where id = $1', [order.id])
    assert.equal(await eligible(player), false)
    await assert.rejects(purchase(player), /V3_PACKAGE_LIMIT/)
  }
})

test('competing PayPal order reservations and manual orders share one hold', async () => {
  const attempts = await Promise.allSettled([reserve('Racing', 'ORDERA'), reserve(' RACING ', 'ORDERB')])
  assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1)
  const winner = attempts[0].status === 'fulfilled' ? 'ORDERA' : 'ORDERB'
  const loser = winner === 'ORDERA' ? 'ORDERB' : 'ORDERA'
  await reserve('Racing', winner)
  assert.equal(await eligible('Racing', starter, winner), true)
  assert.equal(await eligible('Racing'), false)
  assert.equal(await eligible('Racing', starter, loser), false)
  await assert.rejects(purchase('Racing'), /V3_PACKAGE_LIMIT/)
  await assert.rejects(purchase('Racing', completedPayPal(loser)), /V3_PACKAGE_LIMIT/)
  await assert.rejects(purchase('Racing', { payment_method: 'paypal', paypal_order_id: winner }), /completed PayPal/)
  await purchase('Racing', completedPayPal(winner))
  await reserve('Racing', winner)
  await assert.rejects(reserve('Racing', 'ORDERC'), /V3_PACKAGE_LIMIT/)
  await assert.rejects(reserve('DifferentAccount', winner), /unique constraint/)
})

test('V3 ordinary packages can repeat and retain full listed value without V1 or V2 rules', async () => {
  const ordinary = {
    selected_package_id: 'v3-diamond-summon-100', selected_package_title: 'V3 Diamond & Summon I',
    selected_package_amount: 100, package_quantity: 2, amount: 13000, currency: 'PHP',
    created_at: '2026-12-06T08:00:00Z',
  }
  for (let i = 0; i < 2; i++) {
    const row = await purchase('Normal', ordinary)
    assert.equal(Number(row.cumulative_credit_usd), 200)
    assert.deepEqual(row.boosting_bonus_rewards, [])
  }
  for (const server of ['v1', 'v2']) {
    await assert.rejects(purchase('WrongServer', { ...ordinary, server }), /donations_v3_package_server_check/)
    const row = await purchase('Legacy', {
      server, selected_package_id: 'boosting-50', selected_package_title: 'BOOSTING PACKAGE',
    })
    assert.equal(Number(row.cumulative_credit_usd), server === 'v1' ? 50 : 100)
  }
  await assert.rejects(purchase('WrongPackage', { selected_package_id: 'currency-50' }), /donations_v3_package_server_check/)
})

test('missing review status does not prevent a receipt hold', async () => {
  await purchase('NullReview', { status: null, fulfillment_status: null })
  assert.equal(await eligible('NullReview'), false)
  await assert.rejects(purchase('NullReview'), /V3_PACKAGE_LIMIT/)
})

test('only the service role can check or reserve a limited package', async () => {
  await db.exec('set role anon')
  try {
    await assert.rejects(eligible('Anonymous'), /permission denied/)
    await assert.rejects(reserve('Anonymous', 'ORDERZ'), /permission denied/)
    await assert.rejects(db.query('select * from v3_shop_private.limited_package_claims'), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  try {
    assert.equal(await eligible('Service'), true)
    await reserve('Service', 'SERVICEORDER')
  } finally {
    await db.exec('reset role')
  }
  assert.equal(await eligible('Service'), false)
})
