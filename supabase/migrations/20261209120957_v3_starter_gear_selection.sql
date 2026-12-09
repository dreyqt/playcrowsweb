-- Keep the Starter rewards from checkout through later fulfillment.
set local lock_timeout = '5s';
alter table public.donations
  add column v3_starter_gear_selection boolean not null default false,
  add constraint donations_v3_starter_gear_selection_check
    check (
      not v3_starter_gear_selection
      or (server is not distinct from 'v3' and selected_package_id is not distinct from 'v3-starter-50')
    );
