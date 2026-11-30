-- Allow every active staff account to resolve its own school's dashboard letterhead.
-- Keep school selection scoped to the signed-in account; no cross-school access is added.
CREATE OR REPLACE FUNCTION public.get_my_school_for_branding()
RETURNS SETOF public.schools
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT sc.*
  FROM public.schools AS sc
  WHERE sc.id IN (
    SELECT sm.school_id
    FROM public.school_members AS sm
    WHERE sm.user_id = auth.uid()
      AND sm.role = 'school_admin'
      AND sm.is_active IS TRUE
    UNION
    SELECT sap.school_id
    FROM public.school_admin_profiles AS sap
    WHERE sap.user_id = auth.uid()
    UNION
    SELECT ssa.school_id
    FROM public.school_staff_accounts AS ssa
    WHERE ssa.user_id = auth.uid()
      AND ssa.is_active IS TRUE
  )
  ORDER BY sc.school_name
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.get_my_school_for_branding() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_school_for_branding() TO authenticated;

-- All active staff may view their own school's branding on the dashboard.
DROP POLICY IF EXISTS school_staff_read_school_branding ON public.school_branding;
CREATE POLICY school_staff_read_school_branding
ON public.school_branding
FOR SELECT
TO authenticated
USING (public.is_active_school_staff_for_school(school_id, NULL));
