-- Rejected V3 applications may retry after new claims close. Approval is final
-- for the same event, regardless of submission date. Existing history is kept.
begin;

-- Only eligibility and a matching rejected reference are returned, never private
-- identity/proof fields. A closed-period retry must match BOTH submitted IDs.
create function public.get_v3_beta_claim_eligibility(
  p_player_id text,p_discord_id text,p_event_type text
)
returns table(allowed boolean,reason text,retry_reference text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_player text:=lower(btrim(coalesce(p_player_id,'')));
  v_discord text:=lower(btrim(coalesce(p_discord_id,'')));
  v_retry text;
begin
  if length(v_player) not between 2 and 100 or length(v_discord) not between 2 and 64
     or coalesce(p_player_id,'') ~ '[[:cntrl:]]' or coalesce(p_discord_id,'') ~ '[[:cntrl:]]'
     or p_event_type is null or p_event_type not in ('share_fb','invite_discord','share_livestream') then
    return query select false,'invalid'::text,null::text;
    return;
  end if;
  if exists(select 1 from public.v3_beta_claims c where c.event_type=p_event_type
    and c.status='approved'
    and (lower(btrim(c.player_id))=v_player or lower(btrim(c.discord_id))=v_discord)) then
    return query select false,'approved'::text,null::text;
    return;
  end if;
  -- Keep the current application in the review queue rather than creating a
  -- second concurrent application. A rejection immediately releases this hold.
  if exists(select 1 from public.v3_beta_claims c where c.event_type=p_event_type
    and c.status in ('for_review','pending')
    and (lower(btrim(c.player_id))=v_player or lower(btrim(c.discord_id))=v_discord)) then
    return query select false,'under_review'::text,null::text;
    return;
  end if;
  select c.reference_code into v_retry from public.v3_beta_claims c
    where c.event_type=p_event_type and c.status='rejected'
      and lower(btrim(c.player_id))=v_player and lower(btrim(c.discord_id))=v_discord
    order by c.created_at desc,c.id desc limit 1;
  if v_retry is not null then
    return query select true,'retry'::text,v_retry;
  elsif coalesce((select s.enabled from public.v3_beta_claim_settings s where s.id=true),false) then
    return query select true,'open'::text,null::text;
  else
    return query select false,'closed'::text,null::text;
  end if;
end;
$$;
revoke all on function public.get_v3_beta_claim_eligibility(text,text,text) from public,anon,authenticated;
grant execute on function public.get_v3_beta_claim_eligibility(text,text,text) to anon,authenticated;

-- A reference is obtained by matching both private Player ID and Discord ID.
-- It permits an append-only screenshot upload for an eligible rejected invite
-- claim; it does not permit reading or changing any stored proof.
create function public.can_upload_v3_beta_retry_proof(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(
    p_name ~ '^retry/V3-[A-F0-9]{12}/[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and (string_to_array(p_name,'/'))[3]=(now() at time zone 'UTC')::date::text
    and exists(select 1 from public.v3_beta_claims c
      where c.reference_code=(string_to_array(p_name,'/'))[2]
        and c.status='rejected' and c.event_type='invite_discord'
        and not exists(select 1 from public.v3_beta_claims active
          where active.event_type=c.event_type and active.status in ('for_review','pending','approved')
            and (lower(btrim(active.player_id))=lower(btrim(c.player_id))
              or lower(btrim(active.discord_id))=lower(btrim(c.discord_id)))))
    ,false);
$$;
revoke all on function public.can_upload_v3_beta_retry_proof(text) from public,anon,authenticated;
grant execute on function public.can_upload_v3_beta_retry_proof(text) to anon,authenticated;

alter policy "Upload V3 beta proof" on storage.objects
with check (
  bucket_id='v3-beta-proofs' and (
    (name ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
      and (string_to_array(name,'/'))[1]=(now() at time zone 'UTC')::date::text
      and (select s.enabled from public.get_v3_beta_claim_status() s))
    or public.can_upload_v3_beta_retry_proof(name)
  )
);

create or replace function public.submit_v3_beta_claim(
  p_player_id text,p_nickname text,p_discord_id text,p_event_type text,
  p_locale text,p_proof_links jsonb,p_screenshot_path text default null
)
returns table(id uuid,reference_code text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_eligibility record;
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
  select * into v_eligibility from public.get_v3_beta_claim_eligibility(v_player,v_discord,p_event_type);
  if not v_eligibility.allowed then
    case v_eligibility.reason
      when 'approved' then raise exception 'Your claim for this event has already been approved. Further submissions are not allowed.';
      when 'under_review' then raise exception 'Your current claim for this event is still under review. If it is rejected, you can correct and resubmit it.';
      else raise exception 'New beta claims are currently closed. Only rejected claims with the same Player ID and Discord ID can be resubmitted.';
    end case;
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
       or p_screenshot_path !~ '^(retry/V3-[A-F0-9]{12}/)?[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
       or not exists(select 1 from storage.objects o where o.bucket_id='v3-beta-proofs' and o.name=p_screenshot_path) then
      raise exception 'Invite Tracker screenshot is required.';
    end if;
    if p_screenshot_path like 'retry/%' and not exists(
      select 1 from public.v3_beta_claims c
      where c.reference_code=(string_to_array(p_screenshot_path,'/'))[2]
        and c.status='rejected' and c.event_type=p_event_type
        and lower(btrim(c.player_id))=lower(v_player) and lower(btrim(c.discord_id))=lower(v_discord)
    ) then
      raise exception 'This retry screenshot does not belong to your rejected claim.';
    end if;
    if exists(select 1 from public.v3_beta_claims c where c.screenshot_path=p_screenshot_path and c.status<>'rejected') then
      raise exception 'This screenshot has already been submitted for an active claim.';
    end if;
  elsif p_screenshot_path is not null then
    raise exception 'Unexpected screenshot.';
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
  raise exception 'A claim already exists for these details. Check your results before submitting again.';
end;
$$;
revoke all on function public.submit_v3_beta_claim(text,text,text,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_v3_beta_claim(text,text,text,text,text,jsonb,text) to anon,authenticated;

create or replace function public.guard_v3_beta_claim_review()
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
      where other.id<>new.id and other.status='approved' and other.event_type=new.event_type
        and (lower(btrim(other.player_id))=lower(btrim(new.player_id))
          or lower(btrim(other.discord_id))=lower(btrim(new.discord_id)))
    ) then
      raise exception 'This player or Discord account already has an approved claim for this event.';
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

comment on table public.v3_beta_claim_settings is 'Manual switch for NEW V3 claims. Eligible rejected claims may still be corrected and resubmitted while closed.';
comment on function public.get_v3_beta_claim_eligibility(text,text,text) is 'V3 retry eligibility; one approval per event. Rejected retries match both IDs; private claim details are never returned.';
notify pgrst,'reload schema';
commit;
