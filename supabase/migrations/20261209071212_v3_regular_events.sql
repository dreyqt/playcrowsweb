-- Allow staff to publish independent V3 events. No events are seeded.
begin;

alter table public.events
  drop constraint events_server_check,
  add constraint events_server_check check (server in ('v1', 'v2', 'v3'));

alter policy "Public read published events" on public.events
  using (server in ('v1', 'v3') and published_at is not null and status in ('active', 'ended'));

-- Keep the existing public projection limited to reviewed results.
create or replace view public.event_public_results
with (security_invoker = false)
as
select s.id, s.event_id, s.discord_username, s.status,
  case when s.status = 'rejected' then s.rejection_reason else null end as rejection_reason,
  s.reward_sent_at, s.updated_at
from public.event_submissions s
join public.events e on e.id = s.event_id
where e.server in ('v1', 'v3') and e.published_at is not null
  and e.status in ('active', 'ended') and s.status in ('approved', 'rejected');

-- Existing clients still check V1 and historical V2 references.
create or replace function public.get_event_claim_status(p_reference_code text)
returns table (
  reference_code text, event_number text, event_title text, discord_username text,
  status text, rejection_reason text, reward_sent_at timestamptz, updated_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.reference_code, e.event_number, e.title, s.discord_username, s.status,
    case when s.status = 'rejected' then s.rejection_reason else null end,
    s.reward_sent_at, s.updated_at
  from public.event_submissions s
  join public.events e on e.id = s.event_id
  where e.server in ('v1', 'v2')
    and upper(s.reference_code) = upper(btrim(p_reference_code))
  limit 1;
$$;

-- The current client scopes the lookup to the event the player is viewing.
create function public.get_event_claim_status(p_reference_code text, p_event_id uuid)
returns table (
  reference_code text, event_number text, event_title text, discord_username text,
  status text, rejection_reason text, reward_sent_at timestamptz, updated_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.reference_code, e.event_number, e.title, s.discord_username, s.status,
    case when s.status = 'rejected' then s.rejection_reason else null end,
    s.reward_sent_at, s.updated_at
  from public.event_submissions s
  join public.events e on e.id = s.event_id
  where e.id = p_event_id and e.server in ('v1', 'v3') and e.published_at is not null
    and e.status in ('active', 'ended')
    and s.reference_code = upper(btrim(p_reference_code))
  limit 1;
$$;
revoke all on function public.get_event_claim_status(text, uuid) from public, anon, authenticated;
grant execute on function public.get_event_claim_status(text, uuid) to anon, authenticated;

commit;

