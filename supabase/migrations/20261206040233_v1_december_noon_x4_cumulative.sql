-- V1 24-hour cumulative event: Dec 6 noon through Dec 7 noon, GMT+8.
-- All payment methods qualify, including full-price PayPal. No coupon required.
-- Only cumulative credit is multiplied; package items and December Garuda
-- spending remain at the package's full listed value. Existing rows are untouched.

CREATE OR REPLACE FUNCTION public.set_donation_package_credit()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_unit_amount numeric;
  v_quantity integer;
  v_base_credit numeric;
  v_event_at timestamptz;
begin
  -- Status, verification and fulfillment edits must neither recalculate historical
  -- credit nor allow an arbitrary replacement of these server-derived snapshots.
  if tg_op = 'UPDATE' then
    if row(new.server, new.selected_package_id, new.selected_package_title,
           new.selected_package_amount, new.package_quantity, new.currency, new.amount)
       is not distinct from
       row(old.server, old.selected_package_id, old.selected_package_title,
           old.selected_package_amount, old.package_quantity, old.currency, old.amount) then
      new.cumulative_credit_usd := old.cumulative_credit_usd;
      new.boosting_bonus_rewards := old.boosting_bonus_rewards;
      return new;
    end if;
  end if;

  v_quantity := coalesce(new.package_quantity, 1);
  v_unit_amount := new.selected_package_amount;
  if new.selected_package_id like 'boosting-%' then
    v_unit_amount := case new.selected_package_id
      when 'boosting-50' then 50
      when 'boosting-200' then 200
      when 'boosting-500' then 500
      when 'boosting-1000' then 1000
      else null
    end;
    if v_unit_amount is null
       or new.server not in ('v1', 'v2') or new.server is null
       or new.package_quantity is null or new.package_quantity not between 1 and 999
       or new.selected_package_amount is distinct from v_unit_amount
       or new.selected_package_title is distinct from 'BOOSTING PACKAGE' then
      raise exception 'Invalid Boosting package, price, title, server or quantity.';
    end if;
  end if;

  -- Package face value remains the ordinary credit basis, even with a discount.
  -- Legacy records without package metadata use their recorded USD equivalent.
  v_base_credit := case when v_unit_amount is not null
    then v_unit_amount * greatest(v_quantity, 1)
    else new.amount / case new.currency when 'PHP' then 60 when 'GBP' then 0.79 else 1 end
  end;
  -- The public event runs noon-to-noon in GMT+8, independently of V1DEC50.
  -- Provider payments qualify by their verified capture time, including a later
  -- recovery submission. Manual receipts qualify by their original submission
  -- time, so later payment review cannot create or remove the event bonus.
  -- A provider payment without verified evidence must not receive the bonus.
  v_event_at := case when new.payment_method in ('paypal', 'paddle')
    then new.payment_verified_at else new.created_at end;

  new.cumulative_credit_usd := round(v_base_credit * case
    when new.server = 'v1'
      and v_event_at >= timestamptz '2026-12-06 04:00:00+00'
      and v_event_at < timestamptz '2026-12-07 04:00:00+00' then 4
    when new.server = 'v2' and new.selected_package_id in
      ('boosting-50', 'boosting-200', 'boosting-500', 'boosting-1000') then 2
    else 1
  end, 2);
  new.boosting_bonus_rewards := public.get_boosting_bonus_rewards(new.selected_package_id, v_quantity);
  return new;
end;
$function$;

comment on column public.donations.cumulative_credit_usd is
  'Full listed package USD value times quantity. V1 earns 4x from Dec 6, 2026 noon through Dec 7 noon GMT+8; use original manual submission time or verified provider capture time. V2 Boosting remains 2x. Separate from paid amount, reward quantities and December Garuda spending. Count only eligible verified orders; historical null snapshots stay unchanged.';
