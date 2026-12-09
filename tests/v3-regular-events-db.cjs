const assert = require('node:assert/strict')
const { readdirSync, readFileSync } = require('node:fs')
const { join } = require('node:path')
const { before, after, test } = require('node:test')
const { PGlite } = require('@electric-sql/pglite')

const db = new PGlite()
const migrations = join(__dirname, '../supabase/migrations')
const migrationFiles = readdirSync(migrations)
const migration = name => readFileSync(join(migrations, name), 'utf8')
const ids = {
  admin: '00000000-0000-0000-0000-000000000099',
  v1: '00000000-0000-0000-0000-000000000001',
  v2: '00000000-0000-0000-0000-000000000002',
  v3: '00000000-0000-0000-0000-000000000003',
  draft: '00000000-0000-0000-0000-000000000004',
}

async function asRole(role, run, user = '') {
  await db.query("select set_config('app.user_id', $1, false)", [user])
  await db.exec('set role ' + role)
  try {
    return await run()
  } finally {
    await db.exec("reset role; set app.user_id = ''")
  }
}

async function insertEvent(id, server, slug, title) {
  return db.query("insert into events(id,server,slug,event_number,title) values ($1,$2,$3,'001',$4)", [id, server, slug, title])
}

async function publish(id) {
  return db.query("update events set status='active',published_at=now() where id=$1", [id])
}

async function submit(id, name) {
  return (await db.query("select * from submit_event_claim_localized($1,'en',$2,null,null,'{}')", [id, name])).rows[0]
}

before(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('app.user_id', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
    create table admin_users(user_id uuid primary key);
    grant select on admin_users to authenticated;
    create table donations (
      server text, payment_method text, payment_verified_at timestamptz, paypal_order_id text,
      paypal_capture_id text, paypal_payment_status text, paddle_transaction_id text, paddle_payment_status text
    );
  `)
  await db.query('insert into admin_users values ($1)', [ids.admin])
  for (const name of migrationFiles.filter(name => /^202608\d+_event_center.*\.sql$/.test(name)).sort()) {
    await db.exec(migration(name).replace('create extension if not exists pgcrypto;', ''))
  }
  await db.exec(migration('20260908_v2_event_center_launch.sql'))
  await insertEvent(ids.v1, 'v1', 'welcome', 'V1 Welcome')
  await insertEvent(ids.v2, 'v2', 'welcome', 'V2 Welcome')
  await publish(ids.v1)
  await publish(ids.v2)
  await db.query("insert into event_submissions(event_id,reference_code,discord_username,status) values($1,'EV-OLDV2','Old V2 player','approved')", [ids.v2])
  await db.exec(migration('20261106_merged_server_events.sql'))
  await db.exec(migration(migrationFiles.find(name => name.endsWith('_v3_regular_events.sql'))))
  await db.exec(`
    grant select on events, event_submissions to anon;
    grant select, insert, update, delete on events, event_submissions to authenticated;
  `)
})
after(() => db.close())

test('migration starts V3 empty and lets only staff publish a separate V3 catalog', async () => {
  assert.deepEqual((await db.query("select id from events where server='v3'")).rows, [])
  await asRole('authenticated', async () => {
    await assert.rejects(insertEvent(ids.v3, 'v3', 'welcome', 'V3 Welcome'), /row-level security/)
  })
  await asRole('authenticated', async () => {
    await insertEvent(ids.v3, 'v3', 'welcome', 'V3 Welcome')
    await insertEvent(ids.draft, 'v3', 'future', 'V3 Draft')
    await publish(ids.v3)
    assert.equal((await db.query('select * from events')).rows.length, 4)
  }, ids.admin)
  // Even an accidental V2 republication must stay retired.
  await publish(ids.v2)
  await asRole('anon', async () => {
    assert.deepEqual((await db.query('select server,title from events order by server')).rows, [
      { server: 'v1', title: 'V1 Welcome' }, { server: 'v3', title: 'V3 Welcome' },
    ])
    assert.deepEqual((await db.query("select * from get_donation_event_bonus_catalog('v3')")).rows, [])
    assert.equal((await db.query("select * from get_donation_event_bonus_catalog('v1')")).rows[0].title, 'V1 Welcome')
  })
})

test('claims have server-specific cooldowns and scoped status with no access to drafts or V2', async () => {
  let v1, v3
  await asRole('anon', async () => {
    v1 = await submit(ids.v1, 'same.player')
    v3 = await submit(ids.v3, 'same.player')
    assert.ok(v1.reference_code !== v3.reference_code)
    await assert.rejects(submit(ids.v3, 'same.player'), /12 hours/)
    await assert.rejects(submit(ids.draft, 'draft.player'), /not accepting claims/)
    await assert.rejects(submit(ids.v2, 'new.player'), /V2 events no longer accept claims/)
    const status = async (reference, id) => (await db.query('select * from get_event_claim_status($1,$2)', [reference, id])).rows
    assert.equal((await status(' ' + v3.reference_code.toLowerCase() + ' ', ids.v3))[0].status, 'pending')
    assert.deepEqual(await status(v1.reference_code, ids.v3), [])
    assert.deepEqual(await status(v3.reference_code, ids.v1), [])
    assert.deepEqual(await status('EV-OLDV2', ids.v2), [])
    assert.deepEqual((await db.query('select * from get_event_claim_status($1)', [v3.reference_code])).rows, [])
    assert.equal((await db.query('select * from get_event_claim_status($1)', [v1.reference_code])).rows[0].status, 'pending')
    assert.equal((await db.query('select * from get_event_claim_status($1)', ['EV-OLDV2'])).rows[0].status, 'approved')
    assert.deepEqual((await db.query('select * from event_submissions')).rows, [])
  })
  await asRole('authenticated', async () => {
    await db.query("update event_submissions set status='approved', admin_notes='Private staff note' where id=$1", [v3.id])
  }, ids.admin)
  await asRole('anon', async () => {
    const { rows } = await db.query('select * from event_public_results')
    assert.equal(rows.length, 1)
    assert.equal(rows[0].event_id, ids.v3)
    assert.equal(rows[0].status, 'approved')
    assert.ok(!Object.hasOwn(rows[0], 'admin_notes') && !Object.hasOwn(rows[0], 'answers'))
  })
})

