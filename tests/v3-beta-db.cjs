// Run the actual migration against isolated PostgreSQL; no live project calls.
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const path = require('node:path')
const { before, after, test } = require('node:test')
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
const admin = '00000000-0000-0000-0000-000000000099'
const ordinary = '00000000-0000-0000-0000-000000000010'
const migrationsDir = path.join(__dirname, '../supabase/migrations')
const migrationFile = readdirSync(migrationsDir).find(name => name.endsWith('_v3_beta_claim_event.sql'))
assert.ok(migrationFile, 'V3 beta migration exists')
const migration = readFileSync(path.join(migrationsDir, migrationFile), 'utf8')
const retryMigrationFile = readdirSync(migrationsDir).find(name => name.endsWith('_v3_beta_rejected_resubmissions.sql'))
assert.ok(retryMigrationFile, 'V3 retry migration exists')
const retryMigration = readFileSync(path.join(migrationsDir, retryMigrationFile), 'utf8')
const cooldownMigrationFile = readdirSync(migrationsDir).find(name=>name.endsWith('_v3_beta_24_hour_cooldown.sql'))
assert.ok(cooldownMigrationFile,'V3 cooldown correction exists')
const cooldownMigration = readFileSync(path.join(migrationsDir,cooldownMigrationFile),'utf8')
const scalar = async (sql,args=[]) => Object.values((await db.query(sql,args)).rows[0])[0]
const row = async id => (await db.query('select * from public.v3_beta_claims where id=$1',[id])).rows[0]
let serial=0
async function asUser(role,id,fn) {
  await db.exec(`set role ${role}`)
  await db.query("select set_config('app.user_id',$1,false)",[id||''])
  try { return await fn() } finally { await db.exec("reset role; set app.user_id=''") }
}
const asAnon=fn=>asUser('anon','',fn)
const asAdmin=fn=>asUser('authenticated',admin,fn)
const asPlayer=fn=>asUser('authenticated',ordinary,fn)
function values(overrides={}) {
  const n=++serial
  return { player:`Player-${n}`,nickname:'Character',discord:`Discord.${n}!`,event:'share_livestream',locale:'en',
    links:[`https://video.example/stream/${n}`],screenshot:null,...overrides }
}
async function submit(input={}) {
  const v=values(input)
  return (await db.query('select * from public.submit_v3_beta_claim($1,$2,$3,$4,$5,$6::jsonb,$7)',
    [v.player,v.nickname,v.discord,v.event,v.locale,JSON.stringify(v.links),v.screenshot])).rows[0]
}
async function review(id,status,reason=null) {
  return asAdmin(async()=> (await db.query('update public.v3_beta_claims set status=$2,rejection_reason=$3 where id=$1 returning *',[id,status,reason])).rows[0])
}
async function screenshot() {
  const date=await scalar("select (now() at time zone 'UTC')::date::text")
  return `${date}/${crypto.randomUUID()}.png`
}
async function upload(name) {
  return asAnon(()=>db.query("insert into storage.objects(bucket_id,name) values('v3-beta-proofs',$1)",[name]))
}

before(async()=>{
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.user_id',true),'')::uuid$$;
    grant usage on schema public,auth,storage to anon,authenticated;
    create table public.admin_users(user_id uuid primary key);
    insert into public.admin_users values('${admin}');
    grant select on public.admin_users to authenticated;
    create table public.v2_beta_claim_settings(id boolean primary key,enabled boolean);
    insert into public.v2_beta_claim_settings values(true,false);
    create table public.v2_beta_claims(id uuid primary key default gen_random_uuid(),player_id text,proof_links jsonb,status text);
    insert into public.v2_beta_claims(player_id,proof_links,status) values('old-player','["https://video.example/old"]','approved');
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    insert into storage.buckets values('v2-beta-proofs','v2-beta-proofs',false,5242880,array['image/png']);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,created_at timestamptz default now(),unique(bucket_id,name));
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    alter table storage.objects enable row level security;
  `)
  await db.exec(migration)
  const historical=await asAnon(()=>submit({player:'migration-history',discord:'migration-history'}))
  await review(historical.id,'rejected','Historical rejection retained')
  const historyBefore=await row(historical.id)
  await db.exec('update public.v3_beta_claim_settings set enabled=false')
  await db.exec(retryMigration)
  await db.exec(cooldownMigration)
  assert.equal(await scalar('select enabled from public.v3_beta_claim_settings'),false,'Retry migration does not reopen new claims')
  assert.deepEqual(await row(historical.id),historyBefore,'Existing history is unchanged')
  await db.exec('update public.v3_beta_claim_settings set enabled=true')
})
after(()=>db.close())

test('migration enables an isolated V3 campaign and leaves V2 history/settings/bucket intact',async()=>{
  assert.equal(await asAnon(()=>scalar('select enabled from public.get_v3_beta_claim_status()')),true)
  assert.equal(await scalar('select count(*) from public.v2_beta_claims'),1)
  assert.equal(await scalar('select enabled from public.v2_beta_claim_settings'),false)
  assert.equal(await scalar("select count(*) from storage.buckets where id='v2-beta-proofs'"),1)
  assert.equal(await scalar("select count(*) from information_schema.columns where table_name='v3_beta_claim_settings' and column_name in ('starts_at','ends_at')"),0)
})

test('anonymous claim uses V3 reference, trims Unicode Discord names, and begins For Review',async()=>{
  const submitted=await asAnon(()=>submit({player:'  player-trim ',nickname:' Character ',discord:'  測試!._-  '}))
  assert.match(submitted.reference_code,/^V3-[A-F0-9]{12}$/)
  const record=await row(submitted.id)
  assert.equal(record.player_id,'player-trim')
  assert.equal(record.nickname,'Character')
  assert.equal(record.discord_id,'測試!._-')
  assert.equal(record.status,'for_review')
  assert.equal(await scalar('select claim_date::text from public.v3_beta_claims where id=$1',[submitted.id]),await scalar("select (now() at time zone 'Asia/Singapore')::date::text"))
})

test('all six supported locales can submit',async()=>{
  for(const locale of ['en','ko','th','pt','zh-TW','ru']) assert.ok((await asAnon(()=>submit({locale}))).id)
})

test('null and unknown event/locale are explicitly rejected',async()=>{
  for(const item of [{event:null},{event:'unknown'},{locale:null},{locale:'invalid'}])
    await assert.rejects(asAnon(()=>submit(item)),/Invalid event selection/)
})

test('player identity, nickname and Discord bounds/control characters are enforced',async()=>{
  for(const item of [{player:null},{player:' '},{player:'x'},{player:'a'.repeat(101)},{player:'A\nB'},
    {nickname:null},{nickname:'x'},{nickname:'a'.repeat(101)},{nickname:'A\tB'},
    {discord:null},{discord:'x'},{discord:'a'.repeat(65)},{discord:'Name\nOther'}])
    await assert.rejects(asAnon(()=>submit(item)),/Valid V3|valid Discord/)
})

test('proof arrays reject SQL null, JSON null, scalars, wrong count and non-string values',async()=>{
  await assert.rejects(asAnon(()=>db.query("select * from public.submit_v3_beta_claim('valid','Character','Discord','share_fb','en',null,null)")),/Proof links/)
  for(const links of [null,{},'https://video.example/a',[],[1],[null],[true],['https://video.example/a','https://video.example/b']])
    await assert.rejects(asAnon(()=>submit({links})),/Proof links|Complete and unique|Every proof link/)
  const five=['https://a.example/1','https://a.example/2','https://a.example/3','https://a.example/4',1]
  await assert.rejects(asAnon(()=>submit({event:'share_fb',links:five})),/Every proof link/)
})

test('proof URLs must be HTTP(S), bounded, and free of embedded whitespace or control characters',async()=>{
  for(const url of ['javascript:alert(1)','https://','https://evil.example/has space','https://a.example/\nabc','https://a.example/'+'x'.repeat(2048)])
    await assert.rejects(asAnon(()=>submit({links:[url]})),/Every proof link/)
})

test('sharing needs exactly five normalized unique URLs',async()=>{
  const links=Array.from({length:5},(_,i)=>`https://promotion.example/post-${i}`)
  assert.ok((await asAnon(()=>submit({event:'share_fb',links}))).id)
  await assert.rejects(asAnon(()=>submit({event:'share_fb',links:links.slice(0,4)})),/Complete and unique/)
  await assert.rejects(asAnon(()=>submit({event:'share_fb',links:[...links,'https://other.example']})),/Complete and unique/)
  await assert.rejects(asAnon(()=>submit({event:'share_fb',links:[...links.slice(0,4),'HTTP://WWW.PROMOTION.EXAMPLE/post-0/#same']})),/Complete and unique/)
})

test('queued claim holds apply independently to normalized Player ID and Discord ID',async()=>{
  await asAnon(()=>submit({player:'Daily-Player',discord:'Daily.Discord'}))
  await assert.rejects(asAnon(()=>submit({player:'  DAILY-PLAYER  '})),/still under review/)
  await assert.rejects(asAnon(()=>submit({discord:' DAILY.DISCORD '})),/still under review/)
  const links=Array.from({length:5},(_,i)=>`https://new.example/${i}`)
  assert.ok((await asAnon(()=>submit({player:'Daily-Player',discord:'Daily.Discord',event:'share_fb',links}))).id)
})

test('admin review progresses For Review to Pending to Processed and never reopens processed claims',async()=>{
  const claim=await asAnon(()=>submit())
  await assert.rejects(review(claim.id,'approved'),/Invalid beta claim review transition/)
  assert.equal((await review(claim.id,'pending')).status,'pending')
  assert.equal((await review(claim.id,'approved')).status,'approved')
  for(const status of ['for_review','pending','rejected']) await assert.rejects(review(claim.id,status,'reason'),/Invalid beta claim review transition/)
})

test('rejection requires a reason and allows a corrected same-day retry',async()=>{
  const v=values({player:'retry-player',discord:'retry-discord'})
  const claim=await asAnon(()=>submit(v))
  await assert.rejects(review(claim.id,'rejected','  '),/rejection reason/)
  assert.equal((await row(claim.id)).status,'for_review')
  assert.equal((await review(claim.id,'rejected','  Correct the proof  ')).rejection_reason,'Correct the proof')
  assert.ok((await asAnon(()=>submit(v))).id)
  await assert.rejects(review(claim.id,'pending'),/Invalid beta claim review transition/)
})

test('cross-player duplicate proofs flag both claims and only one can be processed',async()=>{
  const first=await asAnon(()=>submit({links:['https://www.duplicate.example/proof/']}))
  const second=await asAnon(()=>submit({links:['http://duplicate.example/proof#fragment']}))
  const a=await row(first.id),b=await row(second.id)
  assert.equal(a.duplicate_link_detected,true)
  assert.equal(b.duplicate_link_detected,true)
  assert.deepEqual(a.duplicate_link_references,[second.reference_code])
  assert.deepEqual(b.duplicate_link_references,[first.reference_code])
  await review(first.id,'pending')
  await review(second.id,'pending')
  await review(first.id,'approved')
  await assert.rejects(review(second.id,'approved'),/Processing blocked/)
  assert.equal((await row(second.id)).status,'pending')
})

test('rejecting a duplicate removes its marker from the other claim',async()=>{
  const links=['https://duplicate-cleanup.example/proof']
  const first=await asAnon(()=>submit({links})),second=await asAnon(()=>submit({links}))
  await review(second.id,'rejected','Invalid proof')
  assert.equal((await row(first.id)).duplicate_link_detected,false)
  assert.deepEqual((await row(first.id)).duplicate_link_references,[])
  assert.equal((await row(second.id)).duplicate_link_detected,false)
})

test('old V2 proof does not conflict with a V3 claim',async()=>{
  const claim=await asAnon(()=>submit({links:['https://video.example/old']}))
  assert.equal((await row(claim.id)).duplicate_link_detected,false)
  await review(claim.id,'pending')
  await review(claim.id,'approved')
  assert.equal(await scalar('select status from public.v2_beta_claims'),'approved')
})

test('public results expose only intended fields and rejection notes',async()=>{
  const claim=await asAnon(()=>submit({player:'private-player',nickname:'private-character',discord:'public-discord'}))
  await review(claim.id,'rejected','Fix the public proof')
  const results=await asAnon(()=>db.query('select * from public.get_v3_beta_public_results()'))
  const result=results.rows.find(r=>r.discord_id==='public-discord')
  assert.deepEqual(Object.keys(result).sort(),['discord_id','event_type','public_status','review_note'])
  assert.equal(result.review_note,'Fix the public proof')
  assert.equal(result.public_status,'rejected')
  assert.ok(results.rows.some(r=>r.public_status==='processed'))
  assert.ok(!JSON.stringify(results.rows).includes('private-player'))
  assert.ok(results.rows.filter(r=>r.public_status!=='rejected').every(r=>r.review_note===null))
})

test('anonymous users cannot read or directly insert/update/delete private claims/settings',async()=>{
  for(const query of ['select * from public.v3_beta_claims','select * from public.v3_beta_claim_settings',
    "update public.v3_beta_claim_settings set enabled=false",'delete from public.v3_beta_claims',
    "insert into public.v3_beta_claims(reference_code,player_id,nickname,discord_id,event_type,locale,proof_links) values('FORGED','Fake','Fake','Fake','share_fb','en','[]')"])
    await assert.rejects(asAnon(()=>db.exec(query)),/permission denied/)
})

test('signed-in non-admin sees no private records and cannot review or close claims',async()=>{
  assert.equal((await asPlayer(()=>db.query('select * from public.v3_beta_claims'))).rows.length,0)
  assert.equal((await asPlayer(()=>db.query('select * from public.v3_beta_claim_settings'))).rows.length,0)
  assert.equal((await asPlayer(()=>db.query("update public.v3_beta_claim_settings set enabled=false returning *"))).rows.length,0)
  const claim=await asAnon(()=>submit())
  assert.equal((await asPlayer(()=>db.query("update public.v3_beta_claims set status='pending' where id=$1 returning *",[claim.id]))).rows.length,0)
  assert.equal((await row(claim.id)).status,'for_review')
})

test('admin may review but cannot rewrite submitted identities or proofs',async()=>{
  const claim=await asAnon(()=>submit())
  await assert.rejects(asAdmin(()=>db.query("update public.v3_beta_claims set player_id='changed' where id=$1",[claim.id])),/permission denied/)
  await assert.rejects(db.query("update public.v3_beta_claims set proof_links='[]' where id=$1",[claim.id]),/cannot be changed/)
  assert.ok((await asAdmin(()=>db.query('select * from public.v3_beta_claim_settings'))).rows[0].enabled)
})

test('private proof bucket enforces supported type/size and anonymous path/date policy',async()=>{
  const bucket=(await db.query("select * from storage.buckets where id='v3-beta-proofs'")).rows[0]
  assert.equal(bucket.public,false)
  assert.equal(Number(bucket.file_size_limit),5242880)
  assert.deepEqual(bucket.allowed_mime_types,['image/jpeg','image/png','image/webp'])
  const valid=await screenshot()
  await upload(valid)
  for(const invalid of ['2020-01-01/'+crypto.randomUUID()+'.png',valid.replace('.png','.exe'),'../'+valid,'random.png'])
    await assert.rejects(upload(invalid),/row-level security/)
  assert.equal((await asAnon(()=>db.query("select * from storage.objects where bucket_id='v3-beta-proofs'"))).rows.length,0)
  assert.equal((await asPlayer(()=>db.query("select * from storage.objects where bucket_id='v3-beta-proofs'"))).rows.length,0)
  assert.equal((await asAnon(()=>db.query('delete from storage.objects where name=$1 returning *',[valid]))).rows.length,0)
  assert.ok((await asAdmin(()=>db.query("select * from storage.objects where bucket_id='v3-beta-proofs'"))).rows.length>0)
})

test('Discord claims require valid invite and existing V3 screenshot, prohibit screenshot reuse',async()=>{
  const proof=await screenshot()
  await upload(proof)
  const base={event:'invite_discord',links:['https://discord.gg/ValidCode'],screenshot:proof}
  await assert.rejects(asAnon(()=>submit({...base,screenshot:null})),/screenshot is required/)
  await assert.rejects(asAnon(()=>submit({...base,screenshot:proof.replace('.png','.jpg')})),/screenshot is required/)
  await assert.rejects(asAnon(()=>submit({...base,links:['https://discord.gg.attacker.example/invite']})),/valid personal Discord/)
  const claim=await asAnon(()=>submit(base))
  assert.ok(claim.id)
  await assert.rejects(asAnon(()=>submit(base)),/screenshot has already been submitted/)
  await assert.rejects(asAnon(()=>submit({screenshot:proof})),/Unexpected screenshot/)
  await review(claim.id,'rejected','Please correct your details')
  assert.ok((await asAnon(()=>submit(base))).id)
})

test('manual closure blocks new submissions and ordinary uploads; reopening keeps history',async()=>{
  const count=await scalar('select count(*) from public.v3_beta_claims')
  await asAdmin(()=>db.query('update public.v3_beta_claim_settings set enabled=false,updated_at=now() where id=true'))
  assert.equal(await asAnon(()=>scalar('select enabled from public.get_v3_beta_claim_status()')),false)
  await assert.rejects(asAnon(()=>submit()),/currently closed/)
  await assert.rejects(upload(await screenshot()),/row-level security/)
  assert.ok((await asAnon(()=>db.query('select * from public.get_v3_beta_public_results()'))).rows.length>0)
  assert.equal(await scalar('select count(*) from public.v3_beta_claims'),count)
  await asAdmin(()=>db.query('update public.v3_beta_claim_settings set enabled=true where id=true'))
  assert.ok((await asAnon(()=>submit())).id)
})

test('all privileged V3 routines use an empty search path and helper routines are not public RPCs',async()=>{
  const routines=(await db.query("select proname,prosecdef,proconfig from pg_proc join pg_namespace on pg_namespace.oid=pronamespace where nspname='public' and proname like '%v3_beta%'")).rows
  assert.ok(routines.length>=6)
  for(const f of routines) assert.ok(f.proconfig.includes('search_path=""'),f.proname)
  for(const fn of ['public.lock_v3_beta_claim_writes()','public.guard_v3_beta_claim_review()','public.normalize_v3_beta_proof_url(text)'])
    assert.equal(await scalar("select has_function_privilege('anon',$1,'EXECUTE')",[fn]),false)
  assert.equal(await scalar("select count(*) from pg_trigger where tgrelid='public.v3_beta_claims'::regclass and tgname='v3_beta_claim_write_lock' and not tgisinternal"),1)
})

const eligibility=v=>asAnon(async()=> (await db.query('select * from public.get_v3_beta_claim_eligibility($1,$2,$3)',[v.player,v.discord,v.event])).rows[0])
const setOpen=enabled=>asAdmin(()=>db.query('update public.v3_beta_claim_settings set enabled=$1 where id=true',[enabled]))
async function legacyClaim(v,status,date=null,age='0 seconds') {
  return (await db.query(`insert into public.v3_beta_claims(reference_code,player_id,nickname,discord_id,event_type,locale,proof_links,status,claim_date,rejection_reason,created_at)
    values($1,$2,$3,$4,$5,'en',$6::jsonb,$7,coalesce($8::date,((now()-$9::interval) at time zone 'Asia/Singapore')::date),case when $7='rejected' then 'Fix the proof' end,now()-$9::interval) returning *`,
    ['V3-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase(),v.player,v.nickname,v.discord,v.event,JSON.stringify(v.links),status,date,age])).rows[0]
}

test('all three rejected event types can retry repeatedly while new claims stay closed',async()=>{
  for(const event of ['share_fb','invite_discord','share_livestream']) {
    await setOpen(true)
    const v=values({event})
    if(event==='share_fb') v.links=Array.from({length:5},(_,i)=>`https://retry.example/${v.player}/${i}`)
    if(event==='invite_discord') {v.links=[`https://discord.gg/${v.player}`];v.screenshot=await screenshot();await upload(v.screenshot)}
    let current=await asAnon(()=>submit(v))
    await setOpen(false)
    for(let attempt=0;attempt<3;attempt++) {
      await review(current.id,'rejected','Please fix your proof')
      assert.deepEqual(await eligibility(v),{allowed:true,reason:'retry',retry_reference:current.reference_code})
      current=await asAnon(()=>submit(v))
      assert.equal((await row(current.id)).status,'for_review')
      assert.equal(await scalar('select enabled from public.v3_beta_claim_settings'),false)
    }
    assert.equal(await scalar("select count(*) from public.v3_beta_claims where player_id=$1 and status='rejected'",[v.player]),3)
  }
  await setOpen(true)
})

test('closed retry requires both normalized IDs and the same event, including historical rejections',async()=>{
  const v=values()
  const rejected=await legacyClaim(v,'rejected')
  await setOpen(false)
  assert.deepEqual(await eligibility({...v,player:` ${v.player.toUpperCase()} `,discord:` ${v.discord.toUpperCase()} `}),{allowed:true,reason:'retry',retry_reference:rejected.reference_code})
  for(const change of [{player:'stranger'},{discord:'stranger'},{event:'share_fb'}]) {
    assert.deepEqual(await eligibility({...v,...change}),{allowed:false,reason:'closed',retry_reference:null})
    await assert.rejects(asAnon(()=>submit({...v,...change})),/New beta claims are currently closed/)
  }
  assert.ok((await asAnon(()=>submit(v))).id)
  await setOpen(true)
})

test('recent approved claims block either identity during cooldown, while other events remain independent',async()=>{
  const v=values()
  await legacyClaim(v,'approved')
  for(const open of [true,false]) {
    await setOpen(open)
    for(const change of [{},{discord:'another-discord'},{player:'another-player'}]) {
      const candidate={...v,...change,player:` ${change.player||v.player.toUpperCase()} `,discord:` ${change.discord||v.discord.toUpperCase()} `}
      assert.deepEqual(await eligibility(candidate),{allowed:false,reason:'approved',retry_reference:null})
      await assert.rejects(asAnon(()=>submit(candidate)),/24-hour cooldown/)
    }
  }
  await setOpen(true)
  const other={...v,event:'share_fb',links:Array.from({length:5},(_,i)=>`https://other-event.example/${v.player}/${i}`)}
  assert.equal((await eligibility(other)).allowed,true)
  assert.ok((await asAnon(()=>submit(other))).id)
})

test('approved claim takes precedence over an older rejected record',async()=>{
  const v=values()
  await legacyClaim(v,'rejected','2026-01-01')
  await legacyClaim(v,'approved','2026-01-02')
  await setOpen(false)
  assert.equal((await eligibility(v)).reason,'approved')
  await assert.rejects(asAnon(()=>submit(v)),/24-hour cooldown/)
  await setOpen(true)
})

test('current review is retained across days, then rejection immediately allows retry',async()=>{
  for(const status of ['for_review','pending']) {
    const v=values()
    const claim=await legacyClaim(v,status)
    await setOpen(false)
    assert.equal((await eligibility(v)).reason,'under_review')
    await assert.rejects(asAnon(()=>submit(v)),/still under review/)
    await review(claim.id,'rejected','Correct proof')
    assert.equal((await eligibility(v)).allowed,true)
    assert.ok((await asAnon(()=>submit(v))).id)
  }
  await setOpen(true)
})

test('rejected Discord claim permits a private retry upload while closed, with path and ownership checks',async()=>{
  const v=values({event:'invite_discord',links:['https://discord.gg/retryOwner']})
  v.screenshot=await screenshot();await upload(v.screenshot)
  const first=await asAnon(()=>submit(v))
  await review(first.id,'rejected','Replace screenshot')
  await setOpen(false)
  const proof=`retry/${first.reference_code}/${await screenshot()}`
  await upload(proof)
  assert.equal((await asAnon(()=>db.query('select * from storage.objects where name=$1',[proof]))).rows.length,0)
  assert.equal((await asAnon(()=>db.query('delete from storage.objects where name=$1 returning *',[proof]))).rows.length,0)
  for(const invalid of [proof.replace(first.reference_code,'V3-000000000000'),proof.replace(/\d{4}-\d{2}-\d{2}/,'2020-01-01'),proof.replace('.png','.exe'),'../'+proof])
    await assert.rejects(upload(invalid),/row-level security/)
  await assert.rejects(upload(await screenshot()),/row-level security/)
  await setOpen(true)
  await assert.rejects(asAnon(()=>submit({event:'invite_discord',links:['https://discord.gg/stranger'],screenshot:proof})),/does not belong/)
  await setOpen(false)
  const retry=await asAnon(()=>submit({...v,screenshot:proof}))
  assert.equal((await row(retry.id)).screenshot_path,proof)
  await assert.rejects(upload(`retry/${first.reference_code}/${await screenshot()}`),/row-level security/)
  await review(retry.id,'pending');await review(retry.id,'approved')
  assert.equal((await eligibility(v)).reason,'approved')
  await assert.rejects(upload(`retry/${first.reference_code}/${await screenshot()}`),/row-level security/)
  await setOpen(true)
})

test('rejected non-invite references cannot authorize screenshot uploads',async()=>{
  const v=values(),first=await asAnon(()=>submit(v))
  await review(first.id,'rejected','Correct link')
  await setOpen(false)
  await assert.rejects(upload(`retry/${first.reference_code}/${await screenshot()}`),/row-level security/)
  await setOpen(true)
})

test('rejected screenshot can be reused after another rejection without uploading again',async()=>{
  const v=values({event:'invite_discord',links:['https://discord.gg/reuseProof']})
  v.screenshot=await screenshot();await upload(v.screenshot)
  const first=await asAnon(()=>submit(v))
  await review(first.id,'rejected','Correct nickname')
  await setOpen(false)
  const second=await asAnon(()=>submit({...v,nickname:'Corrected Nickname'}))
  await review(second.id,'rejected','Correct again')
  assert.ok((await asAnon(()=>submit({...v,nickname:'Final Nickname'}))).id)
  await setOpen(true)
})

test('admin cannot approve queued duplicates submitted inside the same 24-hour period',async()=>{
  for(const same of ['player','discord']) {
    const v=values()
    const first=await legacyClaim(v,'pending','2026-01-01')
    const other=values({[same]:` ${v[same].toUpperCase()} `})
    const second=await legacyClaim(other,'pending','2026-01-02')
    await review(first.id,'approved')
    await assert.rejects(review(second.id,'approved'),/within the same 24-hour submission cooldown/)
    assert.equal((await row(second.id)).status,'pending')
  }
})

test('eligibility output stays minimal, invalid inputs fail closed and ordinary players cannot change rules',async()=>{
  const v=values()
  assert.deepEqual(Object.keys(await eligibility(v)).sort(),['allowed','reason','retry_reference'])
  for(const change of [{player:null},{player:'a'},{discord:'x\ny'},{event:null},{event:'invalid'}])
    assert.deepEqual(await eligibility({...v,...change}),{allowed:false,reason:'invalid',retry_reference:null})
  assert.equal(await asAnon(()=>scalar('select public.can_upload_v3_beta_retry_proof(null)')),false)
  assert.equal(await scalar("select has_function_privilege('anon','public.get_v3_beta_claim_eligibility(text,text,text)','EXECUTE')"),true)
  assert.equal(await scalar("select has_table_privilege('anon','public.v3_beta_claims','SELECT')"),false)
  assert.equal(await scalar("select status from public.v2_beta_claims"),'approved')
})

test('24-hour boundary denies 23:59:59 and permits exactly 24:00:00 and later',async()=>{
  // One transaction fixes now() so the exact boundary is deterministic.
  await db.exec('begin')
  try {
    for(const [age,allowed] of [['23 hours 59 minutes 59 seconds',false],['24 hours',true],['24 hours 1 second',true]]) {
      const v=values()
      const old=await legacyClaim(v,'approved',null,age)
      assert.equal((await eligibility(v)).allowed,allowed,age)
      if(allowed) {
        const next=await asAnon(()=>submit(v))
        await review(next.id,'pending');await review(next.id,'approved')
        assert.equal((await row(old.id)).status,'approved','Earlier reward history preserved')
        assert.equal((await eligibility(v)).reason,'approved','New approved claim starts its own 24-hour window')
      }
    }
  } finally {await db.exec('rollback')}
})

test('old approval is not a permanent ban and mutable review timestamps do not restart the cooldown',async()=>{
  for(const same of ['player','discord']) {
    const v=values()
    const old=await legacyClaim(v,'approved',null,'30 hours')
    assert.ok(new Date(old.updated_at)>new Date(old.created_at),'Legacy review time is later than submission')
    const candidate=values({[same]:` ${v[same].toUpperCase()} `})
    assert.equal((await eligibility(candidate)).allowed,true)
    assert.ok((await asAnon(()=>submit(candidate))).id)
  }
})

test('a different claim date does not bypass an unexpired 24-hour cooldown',async()=>{
  const v=values()
  const yesterday=await scalar("select ((now() at time zone 'Asia/Singapore')::date-1)::text")
  await legacyClaim(v,'approved',yesterday,'1 hour')
  assert.equal((await eligibility(v)).reason,'approved')
  await assert.rejects(asAnon(()=>submit(v)),/24-hour cooldown/)
})

test('expiry permits a new claim only while new claims are open',async()=>{
  const v=values()
  await legacyClaim(v,'approved',null,'30 hours')
  await setOpen(false)
  assert.deepEqual(await eligibility(v),{allowed:false,reason:'closed',retry_reference:null})
  await assert.rejects(asAnon(()=>submit(v)),/New beta claims are currently closed/)
  await setOpen(true)
  assert.ok((await asAnon(()=>submit(v))).id)
})

test('rejection before a later approval cannot be reused to evade closed new claims after cooldown',async()=>{
  const v=values()
  await legacyClaim(v,'rejected',null,'72 hours')
  await legacyClaim(v,'approved',null,'48 hours')
  await setOpen(false)
  assert.deepEqual(await eligibility(v),{allowed:false,reason:'closed',retry_reference:null})
  await assert.rejects(asAnon(()=>submit(v)),/New beta claims are currently closed/)
  await setOpen(true)
})

test('a newer rejection after an expired approval can retry immediately while closed',async()=>{
  const v=values()
  await legacyClaim(v,'approved',null,'48 hours')
  const rejected=await legacyClaim(v,'rejected',null,'1 minute')
  await setOpen(false)
  assert.deepEqual(await eligibility(v),{allowed:true,reason:'retry',retry_reference:rejected.reference_code})
  assert.ok((await asAnon(()=>submit(v))).id)
  await setOpen(true)
})

test('a rejected attempt cannot cancel the cooldown from a different recent approved claim',async()=>{
  const v=values()
  await legacyClaim(v,'approved',null,'20 hours')
  await legacyClaim(v,'rejected',null,'1 minute')
  assert.equal((await eligibility(v)).reason,'approved')
  await assert.rejects(asAnon(()=>submit(v)),/24-hour cooldown/)
})

test('Discord screenshot upload eligibility follows expired approvals and current rejected retries',async()=>{
  const v=values({event:'invite_discord',links:['https://discord.gg/expiredCooldown']})
  const consumed=await legacyClaim(v,'rejected',null,'72 hours')
  await legacyClaim(v,'approved',null,'48 hours')
  await setOpen(false)
  await assert.rejects(upload(`retry/${consumed.reference_code}/${await screenshot()}`),/row-level security/)
  const current=await legacyClaim(v,'rejected',null,'1 minute')
  const proof=`retry/${current.reference_code}/${await screenshot()}`
  await upload(proof)
  assert.ok((await asAnon(()=>submit({...v,screenshot:proof}))).id)
  assert.equal((await asAnon(()=>db.query('select * from storage.objects where name=$1',[proof]))).rows.length,0)
  await setOpen(true)
})

test('separate claim periods can both be approved, including out-of-order staff review',async()=>{
  for(const reverse of [false,true]) {
    const v=values()
    const first=await legacyClaim(v,'pending',null,'72 hours')
    const second=await legacyClaim(v,'pending',null,'24 hours')
    const ordered=reverse?[second,first]:[first,second]
    for(const claim of ordered)assert.equal((await review(claim.id,'approved')).status,'approved')
  }
})

test('out-of-order approval cannot bypass the 24-hour limit for historical duplicate claims',async()=>{
  const v=values()
  const older=await legacyClaim(v,'pending','2026-01-01','23 hours')
  const newer=await legacyClaim(v,'pending','2026-01-02','1 hour')
  await review(newer.id,'approved')
  await assert.rejects(review(older.id,'approved'),/24-hour submission cooldown/)
})
