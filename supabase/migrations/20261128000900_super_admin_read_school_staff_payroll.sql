-- Allow platform Super Admin to inspect school staff and payroll records across schools.
-- Write permissions remain restricted to each school's authorized staff.
create policy "super_admin_read_school_staff_directory"
on public.school_staff_directory for select to authenticated
using (public.is_super_admin());

create policy "super_admin_read_staff_salary_profiles"
on public.staff_salary_profiles for select to authenticated
using (public.is_super_admin());

create policy "super_admin_read_staff_salary_advances"
on public.staff_salary_advances for select to authenticated
using (public.is_super_admin());

create policy "super_admin_read_monthly_payroll_runs"
on public.monthly_payroll_runs for select to authenticated
using (public.is_super_admin());

create policy "super_admin_read_monthly_payroll_items"
on public.monthly_payroll_items for select to authenticated
using (public.is_super_admin());