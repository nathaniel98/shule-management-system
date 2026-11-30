-- Allow school administrators to remove an incorrect salary setup.
-- RLS remains enforced by the existing salary_profiles_admin_write policy.
GRANT DELETE ON public.staff_salary_profiles TO authenticated;
