-- Add first-class tea break periods without rewriting existing lesson records.
ALTER TABLE public.school_timetable
  ADD COLUMN entry_type text NOT NULL DEFAULT 'lesson';

ALTER TABLE public.school_timetable
  ALTER COLUMN subject_id DROP NOT NULL;

ALTER TABLE public.school_timetable
  ADD CONSTRAINT school_timetable_entry_type_check
  CHECK (entry_type IN ('lesson', 'break'));

ALTER TABLE public.school_timetable
  ADD CONSTRAINT school_timetable_entry_type_fields_check
  CHECK (
    (entry_type = 'lesson' AND subject_id IS NOT NULL)
    OR
    (entry_type = 'break' AND subject_id IS NULL AND teacher_id IS NULL AND stream_id IS NULL)
  );

COMMENT ON COLUMN public.school_timetable.entry_type IS
  'lesson for a subject period; break for a school break such as tea time';

-- Staff can view published school-wide breaks, even when they have no teacher assignment.
DROP POLICY IF EXISTS timetable_staff_read_published ON public.school_timetable;

CREATE POLICY timetable_staff_read_published
ON public.school_timetable
FOR SELECT
USING (
  is_published IS TRUE
  AND (
    EXISTS (
      SELECT 1
      FROM get_my_staff_role() staff
      WHERE staff.role = 'class_teacher'
        AND staff.school_id = school_timetable.school_id
        AND staff.class_id = school_timetable.class_id
        AND staff.is_active IS TRUE
    )
    OR (
      get_my_timetable_teacher_id() IS NOT NULL
      AND get_my_timetable_teacher_id() = teacher_id
    )
    OR (
      entry_type = 'break'
      AND EXISTS (
        SELECT 1
        FROM get_my_staff_role() staff
        WHERE staff.school_id = school_timetable.school_id
          AND staff.is_active IS TRUE
      )
    )
  )
);
