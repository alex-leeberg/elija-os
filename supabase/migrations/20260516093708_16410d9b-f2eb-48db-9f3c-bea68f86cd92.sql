UPDATE public.parent_phone_links
SET
  verified_at = COALESCE(verified_at, now()),
  verification_code_hash = NULL,
  verification_code_expires_at = NULL,
  verification_attempts = 0,
  verification_last_sent_at = COALESCE(verification_last_sent_at, now()),
  updated_at = now()
WHERE phone_e164 = '+4917648982393'
  AND is_deleted = false;