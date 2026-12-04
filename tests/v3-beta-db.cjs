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

test('daily restriction applies independently to normalized Player ID and Discord ID',async()=>{
  await asAnon(()=>submit({player:'Daily-Player',discord:'Daily.Discord'}))
  await assert.rejects(asAnon(()=>submit({player:'  DAILY-PLAYER  '})),/active submission/)
  await assert.rejects(asAnon(()=>submit({discord:' DAILY.DISCORD '})),/active submission/)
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

test('manual closure blocks submissions and uploads; reopening restores submissions without deleting data',async()=>{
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
