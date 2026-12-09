-- Retire public V3 beta submissions and preserve the staff review archive.
begin;

select pg_advisory_xact_lock(hashtextextended('playcrows:v3-beta-claims', 0));

update public.v3_beta_claim_settings
set enabled = false, updated_at = now()
where id = true and enabled;

revoke update (enabled, updated_at) on public.v3_beta_claim_settings from authenticated;
revoke execute on function public.submit_v3_beta_claim(text, text, text, text, text, jsonb, text) from public, anon, authenticated;
revoke execute on function public.get_v3_beta_claim_eligibility(text, text, text) from public, anon, authenticated;
revoke execute on function public.get_v3_beta_public_results() from public, anon, authenticated;
revoke execute on function public.can_upload_v3_beta_retry_proof(text) from public, anon, authenticated;
drop policy if exists "Upload V3 beta proof" on storage.objects;

commit;
