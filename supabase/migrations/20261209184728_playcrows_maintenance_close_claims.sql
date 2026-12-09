-- Close the public claim forms while PlayCrows is under maintenance.
-- Existing claims and staff moderation stay available.
revoke execute on function public.submit_event_claim(uuid, text, text, text, jsonb)
  from public, anon, authenticated;
revoke execute on function public.submit_event_claim_localized(uuid, text, text, text, text, jsonb)
  from public, anon, authenticated;
