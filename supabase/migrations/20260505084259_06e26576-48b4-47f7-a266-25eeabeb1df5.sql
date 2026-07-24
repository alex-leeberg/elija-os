DO $$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        policyname ILIKE '%brand%assets%'
        OR COALESCE(qual, '') ILIKE '%brand-assets%'
        OR COALESCE(with_check, '') ILIKE '%brand-assets%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', policy_record.policyname);
  END LOOP;
END $$;

CREATE POLICY "brand-assets permissive select"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'brand-assets');

CREATE POLICY "brand-assets permissive insert"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'brand-assets');

CREATE POLICY "brand-assets permissive update"
ON storage.objects
FOR UPDATE
TO anon, authenticated
USING (bucket_id = 'brand-assets')
WITH CHECK (bucket_id = 'brand-assets');

CREATE POLICY "brand-assets permissive delete"
ON storage.objects
FOR DELETE
TO anon, authenticated
USING (bucket_id = 'brand-assets');