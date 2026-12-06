// Runs the actual cumulative-credit migrations in isolated PostgreSQL only.
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const path = require('node:path')
const { before, after, test } = require('node:test')
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
const migrations = path.join(__dirname, '../supabase/migrations')
const migrationName = readdirSync(migrations).find(name => name.endsWith('_v1_december_noon_x4_cumulative.sql'))
assert.ok(migrationName, 'The scheduled cumulative-credit migration must exist')
const START = '2026-12-06T04:00:00.000Z', END = '2026-12-07T04:00:00.000Z'
const BEFORE = '2026-12-06T03:59:59.999Z', LAST = '2026-12-07T03:59:59.999Z'
const LATER = '2026-12-10T04:00:00.000Z'
let historical

async function purchase(options = {}) {
  const data = {
    server: 'v1', selected_package_id: 'december-supply-100',
    selected_package_title: 'DECEMBER PACKAGE', selected_package_amount: 100,
    package_quantity: 2, currency: 'USD', amount: 100, promo_code: 'V1DEC50',
    discount_percent: 50, payment_method: 'gcash', created_at: START,
    // These caller-supplied values must always be replaced by the actual trigger.
    cumulative_credit_usd: 999999, boosting_bonus_rewards: '[{"name":"forged","quantity":999}]',
    ...options,
  }
  const keys = Object.keys(data)
  return (await db.query(`insert into donations(${keys.join(',')}) values(${keys.map((_, i) => '$' + (i + 1)).join(',')}) returning *`, Object.values(data))).rows[0]
}
async function update(id, fields) {
  const keys = Object.keys(fields)
  return (await db.query(`update donations set ${keys.map((key, i) => key + '=$' + (i + 1)).join(',')} where id=$${keys.length + 1} returning *`, [...Object.values(fields), id])).rows[0]
}
before(async () => {
  await db.exec(`create table donations (
    id uuid primary key default gen_random_uuid(), server text,
    created_at timestamptz not null default now(), selected_package_id text,
    selected_package_title text, selected_package_amount numeric, package_quantity integer,
    currency text, amount numeric, promo_code text, discount_percent numeric,
    status text not null default 'pending', payment_verified_at timestamptz,
    fulfillment_status text not null default 'not_delivered', payment_method text,
    event_bonus_selection_count integer default 2, december_verified_total_usd numeric default 200
  );`)
  await db.exec(readFileSync(path.join(migrations, '20261015_boosting_packages.sql'), 'utf8'))
  historical = await purchase({created_at: BEFORE})
  await db.exec(readFileSync(path.join(migrations, migrationName), 'utf8'))
})
after(async () => db.close())

test('migration leaves historical orders untouched and does not rewrite their credit on review', async () => {
  assert.deepEqual((await db.query('select * from donations where id=$1', [historical.id])).rows[0], historical)
  const reviewed = await update(historical.id, {status: 'approved', payment_verified_at: START, cumulative_credit_usd: 800})
  assert.equal(Number(reviewed.cumulative_credit_usd), 200)
})

test('manual receipts qualify exactly from Dec6 noon inclusive to Dec7 noon exclusive GMT+8', async () => {
  for (const [time, expected] of [[BEFORE,200],[START,800],[LAST,800],[END,200]]) {
    for (const method of ['gcash','wise','bybit']) {
      const row = await purchase({created_at: time, payment_method: method})
      assert.equal(Number(row.cumulative_credit_usd), expected, method + ' at ' + time)
    }
  }
})

test('full listed USD value, quantity and 4x remain separate from discounted cash, currencies and coupon use', async () => {
  for (const [currency, rate] of [['USD',1],['PHP',60],['GBP',0.79]]) {
    for (const discounted of [true,false]) {
      const row = await purchase({currency, amount: (discounted ? 100 : 200) * rate, promo_code: discounted ? 'V1DEC50' : null, discount_percent: discounted ? 50 : 0})
      assert.equal(Number(row.cumulative_credit_usd),800)
      assert.equal(Number(row.amount),(discounted ? 100 : 200) * rate)
      assert.equal(Number(row.selected_package_amount) * row.package_quantity,200)
      assert.equal(row.event_bonus_selection_count,2)
      assert.equal(Number(row.december_verified_total_usd),200)
      assert.deepEqual(row.boosting_bonus_rewards,[])
    }
  }
})

test('full-price PayPal and Paddle qualify by verified capture time even when recovered after expiry', async () => {
  for (const method of ['paypal','paddle']) {
    for (const [time, expected] of [[BEFORE,200],[START,800],[LAST,800],[END,200],[null,200]]) {
      const row = await purchase({payment_method: method, created_at: LATER, payment_verified_at: time, amount:200, promo_code:null, discount_percent:0})
      assert.equal(Number(row.cumulative_credit_usd), expected, method + ' captured at ' + time)
    }
    const lateCapture = await purchase({payment_method:method, created_at:START, payment_verified_at:END})
    assert.equal(Number(lateCapture.cumulative_credit_usd),200)
  }
})

test('manual verification time cannot grant or remove bonus and rejected/approved/fulfillment edits keep the snapshot', async () => {
  for (const [submitted, expected] of [[BEFORE,200],[START,800],[END,200]]) {
    let row = await purchase({created_at:submitted, payment_verified_at: START})
    assert.equal(Number(row.cumulative_credit_usd),expected)
    for (const status of ['approved','rejected','pending']) {
      row = await update(row.id,{status,payment_verified_at:LATER,fulfillment_status:'delivered',cumulative_credit_usd:12345,boosting_bonus_rewards:'[{"name":"forged","quantity":999}]'})
      assert.equal(Number(row.cumulative_credit_usd),expected)
      assert.deepEqual(row.boosting_bonus_rewards,[])
    }
  }
})

test('provider webhook timestamp updates cannot double-award or change already recorded credit', async () => {
  const row = await purchase({payment_method:'paypal',created_at:LATER,payment_verified_at:START})
  const updated = await update(row.id,{payment_verified_at:LATER,cumulative_credit_usd:3200,status:'approved'})
  assert.equal(Number(updated.cumulative_credit_usd),800)
})

test('V1 Boosting gets 4x, V2 Boosting keeps 2x, and reward items never multiply with cumulative credit', async () => {
  for (const [server, time, multiplier] of [['v1',START,4],['v1',END,1],['v2',START,2],['v2',END,2]]) {
    const row = await purchase({server,created_at:time,selected_package_id:'boosting-500',selected_package_title:'BOOSTING PACKAGE',selected_package_amount:500,package_quantity:1,amount:500})
    assert.equal(Number(row.cumulative_credit_usd),500 * multiplier)
    assert.deepEqual(row.boosting_bonus_rewards,[{name:'Golden Necklace Insignia (Attributed)',quantity:4},{name:'Golden Ring Insignia (Attribution)',quantity:4}])
  }
  const ordinaryV2 = await purchase({server:'v2'})
  assert.equal(Number(ordinaryV2.cumulative_credit_usd),200)
  await assert.rejects(purchase({selected_package_id:'boosting-500',selected_package_title:'BOOSTING PACKAGE',selected_package_amount:1}), /Invalid Boosting package/)
})

test('trusted package corrections recompute from full listed value without using caller credit', async () => {
  const row = await purchase()
  const corrected = await update(row.id,{package_quantity:3,amount:150,cumulative_credit_usd:1})
  assert.equal(Number(corrected.cumulative_credit_usd),1200)
})

test('legacy rows without package metadata preserve the existing currency fallback', async () => {
  for (const time of [BEFORE,START,END]) {
    const row = await purchase({created_at:time,selected_package_amount:null,selected_package_id:null,selected_package_title:null,package_quantity:null,currency:'PHP',amount:6000})
    assert.equal(Number(row.cumulative_credit_usd),time===START?400:100)
  }
})
