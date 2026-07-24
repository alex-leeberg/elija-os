-- Drop existing brand-assets policies that may rely on user_roles joins
DROP POLICY IF EXISTS "brand-assets public read" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets authenticated insert" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets authenticated update" ON storage.objects;
DROP POLICY IF EXISTS "brand-assets authenticated delete" ON storage.objects;
DROP POLICY IF EXISTS "Allow auth insert" ON storage.objects;
DROP POLICY IF EXISTS "Allow auth update" ON storage.objects;
DROP POLICY IF EXISTS "Allow auth delete" ON storage.objects;
DROP POLICY IF EXISTS "Allow public read brand-assets" ON storage.objects;

-- Public read
CREATE POLICY "brand-assets public read"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'brand-assets');

-- Authenticated write
CREATE POLICY "brand-assets auth insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'brand-assets');

CREATE POLICY "brand-assets auth update"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'brand-assets')
WITH CHECK (bucket_id = 'brand-assets');

CREATE POLICY "brand-assets auth delete"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'brand-assets');