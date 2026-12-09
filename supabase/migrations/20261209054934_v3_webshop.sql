-- V3 shop orders have their own server key and separate limited package claims.
begin;

alter table public.donations
  drop constraint donations_server_check,
  add constraint donations_server_check check (server in ('v1', 'v2', 'v3')),
  add constraint donations_v3_package_server_check check (
    (server = 'v3') = coalesce(selected_package_id like 'v3-%', false)
  );

create schema v3_shop_private;
revoke all on schema v3_shop_private from public, anon, authenticated;

create table v3_shop_private.limited_package_claims (
  player_id_normalized text not null check (player_id_normalized <> ''),
  package_id text not null check (package_id in ('v3-starter-50', 'v3-progression-200')),
  source_donation_id uuid,
  paypal_order_id text unique,
  consumed boolean not null default false,
  primary key (player_id_normalized, package_id)
);
alter table v3_shop_private.limited_package_claims enable row level security;
revoke all on table v3_shop_private.limited_package_claims from public, anon, authenticated;

-- One locked row serializes receipt submissions, PayPal captures and reviews
-- for the same normalized Login ID and package. Keep unused keys for retries.
create function v3_shop_private.lock_limited_package_claim(p_player_id text, p_package_id text)
returns v3_shop_private.limited_package_claims
language plpgsql set search_path = ''
as $$
declare
  v_player text := public.normalize_playcrows_player_id(p_player_id);
  v_claim v3_shop_private.limited_package_claims;
begin
  if coalesce(v_player, '') = '' or length(p_player_id) > 100
     or p_package_id is null or p_package_id not in ('v3-starter-50', 'v3-progression-200') then
    raise exception 'Invalid V3 account or limited package.';
  end if;

  insert into v3_shop_private.limited_package_claims (player_id_normalized, package_id)
  values (v_player, p_package_id)
  on conflict do nothing;

  select * into v_claim
  from v3_shop_private.limited_package_claims
  where player_id_normalized = v_player and package_id = p_package_id
  for update;
  return v_claim;
end;
$$;
revoke all on function v3_shop_private.lock_limited_package_claim(text, text)
  from public, anon, authenticated;

-- The checkout function reads eligibility without exposing the ledger.
create function public.check_v3_shop_package_eligibility(
  p_player_id text, p_package_id text, p_paypal_order_id text default null
)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    length(p_player_id) between 1 and 100
    and coalesce(public.normalize_playcrows_player_id(p_player_id), '') <> ''
    and p_package_id in ('v3-starter-50', 'v3-progression-200')
    and not exists (
      select 1 from v3_shop_private.limited_package_claims c
      where c.player_id_normalized = public.normalize_playcrows_player_id(p_player_id)
        and c.package_id = p_package_id
        and (c.consumed or c.source_donation_id is not null or c.paypal_order_id is not null)
        and (p_paypal_order_id is null or c.paypal_order_id is distinct from p_paypal_order_id)
    ), false);
$$;
revoke all on function public.check_v3_shop_package_eligibility(text, text, text)
  from public, anon, authenticated;
grant execute on function public.check_v3_shop_package_eligibility(text, text, text)
  to service_role;

-- Reserve before capture. An uncertain provider response keeps the hold so a
-- second order cannot charge while the first payment is being reconciled.
create function public.reserve_v3_shop_package_paypal(
  p_player_id text, p_package_id text, p_paypal_order_id text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_claim v3_shop_private.limited_package_claims;
begin
  if coalesce(p_paypal_order_id, '') !~ '^[A-Za-z0-9]{1,64}$' then
    raise exception 'Invalid PayPal order ID.';
  end if;

  v_claim := v3_shop_private.lock_limited_package_claim(p_player_id, p_package_id);
  if v_claim.paypal_order_id = p_paypal_order_id then
    return;
  end if;
  if v_claim.consumed or v_claim.source_donation_id is not null or v_claim.paypal_order_id is not null then
    raise exception 'V3_PACKAGE_LIMIT: This V3 package is limited to one purchase per account and is already purchased or awaiting payment review.';
  end if;

  update v3_shop_private.limited_package_claims set paypal_order_id = p_paypal_order_id
  where player_id_normalized = v_claim.player_id_normalized and package_id = v_claim.package_id;
end;
$$;
revoke all on function public.reserve_v3_shop_package_paypal(text, text, text)
  from public, anon, authenticated;
grant execute on function public.reserve_v3_shop_package_paypal(text, text, text) to service_role;

create function v3_shop_private.guard_limited_package_purchase()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_claim v3_shop_private.limited_package_claims;
  v_consumed boolean;
begin
  if tg_op = 'DELETE' then
    if old.server = 'v3' and old.selected_package_id in ('v3-starter-50', 'v3-progression-200') then
      -- Only unpaid receipt holds can be released by deleting the donation.
      update v3_shop_private.limited_package_claims set source_donation_id = null
      where source_donation_id = old.id and not consumed and paypal_order_id is null;
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if (old.server = 'v3' or new.server = 'v3') and old.server is distinct from new.server then
      raise exception 'A donation cannot be reassigned to or from V3.';
    end if;
    if old.server = 'v3' and old.selected_package_id in ('v3-starter-50', 'v3-progression-200')
       and row(old.id, public.normalize_playcrows_player_id(old.player_id), old.selected_package_id,
         old.package_quantity, old.payment_method, old.paypal_order_id)
       is distinct from
         row(new.id, public.normalize_playcrows_player_id(new.player_id), new.selected_package_id,
           new.package_quantity, new.payment_method, new.paypal_order_id) then
      raise exception 'The account, tier, quantity and payment identity of a limited V3 purchase cannot be changed.';
    end if;
  end if;

  if new.server <> 'v3' or new.selected_package_id is null
     or new.selected_package_id not in ('v3-starter-50', 'v3-progression-200') then
    return new;
  end if;

  if new.package_quantity is distinct from 1 then
    raise exception 'V3_PACKAGE_LIMIT: This V3 package is limited to quantity 1 per account.';
  end if;
  if tg_op = 'INSERT' and new.payment_method = 'paypal'
     and (new.paypal_order_id is null or new.paypal_capture_id is null or new.payment_verified_at is null
       or new.paypal_payment_status is distinct from 'COMPLETED') then
    raise exception 'A completed PayPal payment is required for this V3 package.';
  end if;

  v_claim := v3_shop_private.lock_limited_package_claim(new.player_id, new.selected_package_id);
  v_consumed := new.payment_verified_at is not null or coalesce(new.status = 'approved', false)
    or coalesce(new.fulfillment_status = 'delivered', false);

  if new.status = 'rejected' and not v_consumed then
    if v_claim.source_donation_id = new.id and not v_claim.consumed and v_claim.paypal_order_id is null then
      update v3_shop_private.limited_package_claims set source_donation_id = null
      where player_id_normalized = v_claim.player_id_normalized and package_id = v_claim.package_id;
    end if;
    return new;
  end if;

  if v_claim.source_donation_id = new.id
     or (v_claim.source_donation_id is null and not v_claim.consumed
       and (v_claim.paypal_order_id is null or (
         new.payment_method = 'paypal' and v_claim.paypal_order_id = new.paypal_order_id
       ))) then
    update v3_shop_private.limited_package_claims
    set source_donation_id = new.id,
        paypal_order_id = coalesce(v_claim.paypal_order_id, new.paypal_order_id),
        consumed = v_claim.consumed or v_consumed
    where player_id_normalized = v_claim.player_id_normalized and package_id = v_claim.package_id;
  else
    raise exception 'V3_PACKAGE_LIMIT: This V3 package is limited to one purchase per account and is already purchased or awaiting payment review.';
  end if;

  return new;
end;
$$;
revoke all on function v3_shop_private.guard_limited_package_purchase() from public, anon, authenticated;

create trigger donations_guard_v3_limited_package
before insert or update or delete on public.donations
for each row execute function v3_shop_private.guard_limited_package_purchase();

commit;
