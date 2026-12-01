-- Profile photos for all authenticated accounts and school logos.
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS logo_url text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('profile-photos', 'profile-photos', true, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('school-logos', 'school-logos', true, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Users upload own profile photos" ON storage.objects;
CREATE POLICY "Users upload own profile photos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users update own profile photos" ON storage.objects;
CREATE POLICY "Users update own profile photos"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users delete own profile photos" ON storage.objects;
CREATE POLICY "Users delete own profile photos"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Public read profile and school images" ON storage.objects;
CREATE POLICY "Public read profile and school images"
ON storage.objects FOR SELECT TO public
USING (bucket_id IN ('profile-photos', 'school-logos'));

DROP POLICY IF EXISTS "Super admins upload school logos" ON storage.objects;
CREATE POLICY "Super admins upload school logos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'school-logos' AND public.is_super_admin());

DROP POLICY IF EXISTS "Super admins update school logos" ON storage.objects;
CREATE POLICY "Super admins update school logos"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'school-logos' AND public.is_super_admin())
WITH CHECK (bucket_id = 'school-logos' AND public.is_super_admin());

DROP POLICY IF EXISTS "Super admins delete school logos" ON storage.objects;
CREATE POLICY "Super admins delete school logos"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'school-logos' AND public.is_super_admin());

-- Only platform Super Admin may change the logo URL on school records.
DROP POLICY IF EXISTS schools_super_admin_update_logo ON public.schools;
CREATE POLICY schools_super_admin_update_logo
ON public.schools FOR UPDATE TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());
