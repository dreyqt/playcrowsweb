-- Independent V3 Gunner beta promotion campaign. V2 history is untouched.
-- The advertised test lasts seven days; an administrator closes claims manually.
begin;

create table public.v3_beta_claim_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.v3_beta_claim_settings(id, enabled) values(true, true);

create table public.v3_beta_claims (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  player_id text not null check (length(player_id) between 2 and 100),
  nickname text not null check (length(nickname) between 2 and 100),
  discord_id text not null check (length(discord_id) between 2 and 64),
  event_type text not null check (event_type in ('share_fb','invite_discord','share_livestream')),
  locale text not null check (locale in ('en','ko','th','pt','zh-TW','ru')),
  claim_date date not null default ((now() at time zone 'Asia/Singapore')::date),
  proof_links jsonb not null check (jsonb_typeof(proof_links) = 'array'),
  screenshot_path text,
  duplicate_link_detected boolean not null default false,
  duplicate_link_references text[] not null default '{}'::text[],
  status text not null default 'for_review' check (status in ('for_review','pending','approved','rejected')),
  rejection_reason text check (length(rejection_reason) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index v3_beta_claims_player_daily_event_uq
  on public.v3_beta_claims(lower(btrim(player_id)),event_type,claim_date)
  where status in ('for_review','pending','approved');
create unique index v3_beta_claims_discord_daily_event_uq
  on public.v3_beta_claims(lower(btrim(discord_id)),event_type,claim_date)
  where status in ('for_review','pending','approved');
create unique index v3_beta_claims_active_screenshot_uq
  on public.v3_beta_claims(screenshot_path)
  where screenshot_path is not null and status in ('for_review','pending','approved');
create index v3_beta_claims_review_idx on public.v3_beta_claims(status,created_at desc);

alter table public.v3_beta_claim_settings enable row level security;
alter table public.v3_beta_claims enable row level security;
revoke all on public.v3_beta_claim_settings, public.v3_beta_claims from public,anon,authenticated;
grant select on public.v3_beta_claim_settings, public.v3_beta_claims to authenticated;
grant update(enabled,updated_at) on public.v3_beta_claim_settings to authenticated;
grant update(status,rejection_reason,updated_at) on public.v3_beta_claims to authenticated;
create policy "Admins read V3 beta settings" on public.v3_beta_claim_settings
  for select to authenticated using (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())));
create policy "Admins update V3 beta settings" on public.v3_beta_claim_settings
  for update to authenticated using (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())));
create policy "Admins read V3 beta claims" on public.v3_beta_claims
  for select to authenticated using (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())));
create policy "Admins review V3 beta claims" on public.v3_beta_claims
  for update to authenticated using (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())));

create function public.normalize_v3_beta_proof_url(p_url text)
returns text language sql immutable strict set search_path = ''
as $$
  select regexp_replace(regexp_replace(regexp_replace(lower(btrim(p_url)),
    '^https?://(www\.)?', ''), '#.*$', ''), '/+$', '');
$$;
revoke all on function public.normalize_v3_beta_proof_url(text) from public,anon,authenticated;

-- Take the campaign lock before acquiring claim-row locks. This also serializes
-- direct admin updates, preventing simultaneous duplicate approvals or deadlocks
-- when a rejection updates duplicate markers on another claim.
create function public.lock_v3_beta_claim_writes()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('playcrows:v3-beta-claims',0));
  return null;
end;
$$;
revoke all on function public.lock_v3_beta_claim_writes() from public,anon,authenticated;
create trigger v3_beta_claim_write_lock before insert or update or delete on public.v3_beta_claims
  for each statement execute function public.lock_v3_beta_claim_writes();

create function public.get_v3_beta_claim_status()
returns table(enabled boolean) language sql stable security definer set search_path = ''
as $$ select coalesce((select s.enabled from public.v3_beta_claim_settings s where s.id=true),false); $$;
revoke all on function public.get_v3_beta_claim_status() from public,anon,authenticated;
grant execute on function public.get_v3_beta_claim_status() to anon,authenticated;

create function public.get_v3_beta_public_results()
returns table(discord_id text,event_type text,public_status text,review_note text)
language sql stable security definer set search_path = ''
as $$
  select c.discord_id,c.event_type,
    case when c.status='approved' then 'processed' else c.status end,
    case when c.status='rejected' then c.rejection_reason else null end
  from public.v3_beta_claims c order by c.created_at desc,c.id desc limit 500;
$$;
revoke all on function public.get_v3_beta_public_results() from public,anon,authenticated;
grant execute on function public.get_v3_beta_public_results() to anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('v3-beta-proofs','v3-beta-proofs',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy "Upload V3 beta proof" on storage.objects for insert to anon,authenticated
with check (
  bucket_id='v3-beta-proofs'
  and name ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  and (string_to_array(name,'/'))[1]=(now() at time zone 'UTC')::date::text
  and (select s.enabled from public.get_v3_beta_claim_status() s)
);
create policy "Admins read V3 beta proof" on storage.objects for select to authenticated
using (bucket_id='v3-beta-proofs' and exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())));
-- Anonymous uploads are append-only and private. Do not grant public read/delete
-- access for client-side cleanup; a failed claim can retry with its uploaded path.

create function public.submit_v3_beta_claim(
  p_player_id text,p_nickname text,p_discord_id text,p_event_type text,
  p_locale text,p_proof_links jsonb,p_screenshot_path text default null
)
returns table(id uuid,reference_code text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_reference text;
  v_player text:=btrim(coalesce(p_player_id,''));
  v_nickname text:=btrim(coalesce(p_nickname,''));
  v_discord text:=btrim(coalesce(p_discord_id,''));
  v_claim_date date:=(now() at time zone 'Asia/Singapore')::date;
  v_count integer;
  v_links jsonb;
  v_normalized_links text[];
  v_duplicate_refs text[]:='{}'::text[];
begin
  -- Shared with the statement trigger, before duplicate reads and any row locks.
  perform pg_advisory_xact_lock(hashtextextended('playcrows:v3-beta-claims',0));
  if not coalesce((select s.enabled from public.v3_beta_claim_settings s where s.id=true),false) then
    raise exception 'Beta claims are currently closed.';
  end if;
  if length(v_player) not between 2 and 100 or length(v_nickname) not between 2 and 100
     or coalesce(p_player_id,'') ~ '[[:cntrl:]]' or coalesce(p_nickname,'') ~ '[[:cntrl:]]' then
    raise exception 'Valid V3 Player ID and nickname are required (2-100 characters).';
  end if;
  if length(v_discord) not between 2 and 64 or coalesce(p_discord_id,'') ~ '[[:cntrl:]]' then
    raise exception 'A valid Discord ID or username is required.';
  end if;
  if p_event_type is null or p_event_type not in ('share_fb','invite_discord','share_livestream')
     or p_locale is null or p_locale not in ('en','ko','th','pt','zh-TW','ru') then
    raise exception 'Invalid event selection.';
  end if;
  if jsonb_typeof(p_proof_links) is distinct from 'array' then
    raise exception 'Proof links are required.';
  end if;
  v_count:=jsonb_array_length(p_proof_links);
  if (p_event_type='share_fb' and v_count<>5)
     or (p_event_type in ('invite_discord','share_livestream') and v_count<>1) then
    raise exception 'Complete and unique proof links are required.';
  end if;
  if exists(select 1 from jsonb_array_elements(p_proof_links) e(value)
    where jsonb_typeof(e.value) is distinct from 'string') then
    raise exception 'Every proof link must be a valid HTTP or HTTPS URL.';
  end if;
  if exists(select 1 from jsonb_array_elements_text(p_proof_links) e(value)
    where length(btrim(e.value))>2048 or e.value ~ '[[:cntrl:]]'
      or btrim(e.value) !~* '^https?://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$') then
    raise exception 'Every proof link must be a valid HTTP or HTTPS URL.';
  end if;
  select jsonb_agg(btrim(e.value) order by e.ordinality),
    array_agg(public.normalize_v3_beta_proof_url(e.value) order by e.ordinality)
    into v_links,v_normalized_links
    from jsonb_array_elements_text(p_proof_links) with ordinality e(value,ordinality);
  if (select count(distinct link) from unnest(v_normalized_links) link)<>v_count then
    raise exception 'Complete and unique proof links are required.';
  end if;
  if p_event_type='invite_discord' then
    if (v_links->>0) !~* '^https?://(discord\.gg/|discord\.com/invite/)[a-z0-9-]+/?([?#][^[:space:]]*)?$' then
      raise exception 'A valid personal Discord invite link is required.';
    end if;
    if p_screenshot_path is null
       or p_screenshot_path !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
       or not exists(select 1 from storage.objects o where o.bucket_id='v3-beta-proofs' and o.name=p_screenshot_path) then
      raise exception 'Invite Tracker screenshot is required.';
    end if;
    if exists(select 1 from public.v3_beta_claims c where c.screenshot_path=p_screenshot_path and c.status<>'rejected') then
      raise exception 'This screenshot has already been submitted for an active claim.';
    end if;
  elsif p_screenshot_path is not null then
    raise exception 'Unexpected screenshot.';
  end if;
  if exists(select 1 from public.v3_beta_claims c
    where c.event_type=p_event_type and c.claim_date=v_claim_date
      and c.status in ('for_review','pending','approved')
      and (lower(btrim(c.player_id))=lower(v_player) or lower(btrim(c.discord_id))=lower(v_discord))) then
    raise exception 'You already have an active submission for this event today.';
  end if;
  select coalesce(array_agg(distinct c.reference_code),'{}'::text[])
    into v_duplicate_refs
    from public.v3_beta_claims c
    cross join lateral jsonb_array_elements_text(c.proof_links) link(value)
    where lower(btrim(c.player_id))<>lower(v_player) and c.status in ('for_review','pending','approved')
      and public.normalize_v3_beta_proof_url(link.value)=any(v_normalized_links);
  v_reference:='V3-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.v3_beta_claims(reference_code,player_id,nickname,discord_id,event_type,locale,
    claim_date,proof_links,screenshot_path,duplicate_link_detected,duplicate_link_references)
  values(v_reference,v_player,v_nickname,v_discord,p_event_type,p_locale,v_claim_date,v_links,
    p_screenshot_path,cardinality(v_duplicate_refs)>0,v_duplicate_refs)
  returning v3_beta_claims.id into v_id;
  if cardinality(v_duplicate_refs)>0 then
    update public.v3_beta_claims c
      set duplicate_link_detected=true,
        duplicate_link_references=array(select distinct ref from unnest(c.duplicate_link_references||array[v_reference]) ref),
        updated_at=now()
      where c.reference_code=any(v_duplicate_refs) and c.status in ('for_review','pending','approved');
  end if;
  return query select v_id,v_reference;
exception when unique_violation then
  raise exception 'You already have an active submission for this event today.';
end;
$$;
revoke all on function public.submit_v3_beta_claim(text,text,text,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_v3_beta_claim(text,text,text,text,text,jsonb,text) to anon,authenticated;

create function public.guard_v3_beta_claim_review()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (to_jsonb(new)-array['status','rejection_reason','updated_at','duplicate_link_detected','duplicate_link_references'])
     is distinct from (to_jsonb(old)-array['status','rejection_reason','updated_at','duplicate_link_detected','duplicate_link_references']) then
    raise exception 'Submitted claim details cannot be changed during review.';
  end if;
  if new.status is distinct from old.status then
    if not ((old.status='for_review' and new.status in ('pending','rejected'))
      or (old.status='pending' and new.status in ('approved','rejected'))) then
      raise exception 'Invalid beta claim review transition.';
    end if;
    if new.status='rejected' then
      new.duplicate_link_detected:=false;
      new.duplicate_link_references:='{}'::text[];
      update public.v3_beta_claims c
        set duplicate_link_references=array_remove(c.duplicate_link_references,old.reference_code),
          duplicate_link_detected=cardinality(array_remove(c.duplicate_link_references,old.reference_code))>0,
          updated_at=now()
        where old.reference_code=any(c.duplicate_link_references);
    end if;
    if new.status='approved' and exists(
      select 1 from public.v3_beta_claims other
      cross join lateral jsonb_array_elements_text(other.proof_links) other_link(value)
      cross join lateral jsonb_array_elements_text(new.proof_links) new_link(value)
      where other.id<>new.id and other.status='approved'
        and lower(btrim(other.player_id))<>lower(btrim(new.player_id))
        and public.normalize_v3_beta_proof_url(other_link.value)=public.normalize_v3_beta_proof_url(new_link.value)
    ) then
      raise exception 'Processing blocked: a proof link is already used by a processed claim with a different Player ID.';
    end if;
  end if;
  if new.status='rejected' then
    if length(btrim(coalesce(new.rejection_reason,'')))=0 then
      raise exception 'A rejection reason is required.';
    end if;
    new.rejection_reason:=btrim(new.rejection_reason);
  else
    new.rejection_reason:=null;
  end if;
  new.updated_at:=now();
  return new;
end;
$$;
revoke all on function public.guard_v3_beta_claim_review() from public,anon,authenticated;
create trigger v3_beta_claim_review_guard before update on public.v3_beta_claims
  for each row execute function public.guard_v3_beta_claim_review();

comment on table public.v3_beta_claims is 'Independent V3 Gunner beta promotion claims. V2 records are not reused or reset.';
comment on table public.v3_beta_claim_settings is 'Manual open/close switch for the advertised seven-day V3 test; no automatic closing timestamp was supplied.';
notify pgrst,'reload schema';
commit;
