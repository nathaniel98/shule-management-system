-- Allow school accountants to edit and delete existing salary profiles.
-- School scope is enforced by the accountant helper on both USING and WITH CHECK.
CREATE POLICY salary_profiles_accountant_update
ON public.staff_salary_profiles
FOR UPDATE TO authenticated
USING (public.is_active_school_accountant_for_school(school_id))
WITH CHECK (public.is_active_school_accountant_for_school(school_id));

CREATE POLICY salary_profiles_accountant_delete
ON public.staff_salary_profiles
FOR DELETE TO authenticated
USING (public.is_active_school_accountant_for_school(school_id));

GRANT UPDATE, DELETE ON public.staff_salary_profiles TO authenticated;
