-- Correct teacher visibility: school_staff_accounts is intentionally not
-- directly readable by teachers, so use the SECURITY DEFINER identity RPC.
DROP POLICY IF EXISTS timetable_staff_read_published ON public.school_timetable;
CREATE POLICY timetable_staff_read_published ON public.school_timetable
  FOR SELECT TO authenticated
  USING (
    is_published IS TRUE
    AND (
      EXISTS (
        SELECT 1 FROM public.get_my_staff_role() staff
        WHERE staff.role = 'class_teacher'
          AND staff.school_id = school_timetable.school_id
          AND staff.class_id = school_timetable.class_id
          AND staff.is_active IS TRUE
      )
      OR (
        public.get_my_timetable_teacher_id() IS NOT NULL
        AND public.get_my_timetable_teacher_id() = school_timetable.teacher_id
      )
    )
  );
