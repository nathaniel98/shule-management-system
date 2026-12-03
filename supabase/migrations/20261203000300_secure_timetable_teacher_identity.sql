-- Keep the teacher identity lookup strictly tied to an authenticated user.
CREATE OR REPLACE FUNCTION public.get_my_timetable_teacher_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT ssa.teacher_id
  FROM public.school_staff_accounts ssa
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND ssa.user_id = (SELECT auth.uid())
    AND ssa.is_active IS TRUE
    AND ssa.role = 'teacher'
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_my_timetable_teacher_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_timetable_teacher_id() TO authenticated;
