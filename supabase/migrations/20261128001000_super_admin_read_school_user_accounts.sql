-- Read-only visibility for platform Super Admin in school user management.
create policy "super_admin_read_school_staff_accounts"
on public.school_staff_accounts for select to authenticated
using (public.is_super_admin());

create policy "super_admin_read_school_staff_teaching_assignments"
on public.school_staff_teaching_assignments for select to authenticated
using (public.is_super_admin());