DROP POLICY IF EXISTS "brand-assets public read" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets authenticated insert" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets authenticated update" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets authenticated delete" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets open read" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets open insert" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets open update" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets open delete" ON storage.objects;

CREATE POLICY "brand-assets open read"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'brand-assets');

CREATE POLICY "brand-assets open insert"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'brand-assets');

CREATE POLICY "brand-assets open update"
ON storage.objects FOR UPDATE
TO anon, authenticated
USING (bucket_id = 'brand-assets')
WITH CHECK (bucket_id = 'brand-assets');

CREATE POLICY "brand-assets open delete"
ON storage.objects FOR DELETE
TO anon, authenticated
USING (bucket_id = 'brand-assets');