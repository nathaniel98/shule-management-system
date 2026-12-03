-- School timetable: school-scoped weekly lesson schedule.
CREATE TABLE IF NOT EXISTS public.school_timetable (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  academic_year_id uuid NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  stream_id uuid NULL REFERENCES public.streams(id) ON DELETE SET NULL,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  teacher_id uuid NULL REFERENCES public.teachers(id) ON DELETE SET NULL,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  room text NULL,
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_timetable_valid_time CHECK (start_time < end_time)
);

CREATE INDEX IF NOT EXISTS school_timetable_school_year_day_idx
  ON public.school_timetable (school_id, academic_year_id, day_of_week, start_time);
CREATE INDEX IF NOT EXISTS school_timetable_class_idx
  ON public.school_timetable (class_id, day_of_week, start_time);
CREATE INDEX IF NOT EXISTS school_timetable_teacher_idx
  ON public.school_timetable (teacher_id, day_of_week, start_time);

ALTER TABLE public.school_timetable ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_timetable FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.school_timetable TO authenticated;

-- A teacher may retrieve their own linked teacher record through this RPC;
-- the staff-account table itself remains protected by its existing policies.
CREATE OR REPLACE FUNCTION public.get_my_timetable_teacher_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT ssa.teacher_id
  FROM public.school_staff_accounts ssa
  WHERE ssa.user_id = (SELECT auth.uid())
    AND ssa.is_active IS TRUE
    AND ssa.role = 'teacher'
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_my_timetable_teacher_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_timetable_teacher_id() TO authenticated;

-- Validate that every selected academic entity belongs to the same school.
CREATE OR REPLACE FUNCTION public.validate_school_timetable_refs()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.academic_years ay WHERE ay.id = NEW.academic_year_id AND ay.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Mwaka wa masomo si wa shule hii.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = NEW.class_id AND c.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Darasa si la shule hii.';
  END IF;
  IF NEW.stream_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.streams st WHERE st.id = NEW.stream_id AND st.class_id = NEW.class_id) THEN
    RAISE EXCEPTION 'Mkondo si wa darasa hili.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.subjects s WHERE s.id = NEW.subject_id AND s.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Somo si la shule hii.';
  END IF;
  IF NEW.teacher_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teachers t WHERE t.id = NEW.teacher_id AND t.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Mwalimu si wa shule hii.';
  END IF;

  -- Avoid overlapping periods for the same class/stream or teacher.
  IF EXISTS (
    SELECT 1 FROM public.school_timetable tt
    WHERE tt.school_id = NEW.school_id
      AND tt.academic_year_id = NEW.academic_year_id
      AND tt.day_of_week = NEW.day_of_week
      AND tt.id IS DISTINCT FROM NEW.id
      AND tt.start_time < NEW.end_time AND NEW.start_time < tt.end_time
      AND (
        (tt.class_id = NEW.class_id AND tt.stream_id IS NOT DISTINCT FROM NEW.stream_id)
        OR (NEW.teacher_id IS NOT NULL AND tt.teacher_id = NEW.teacher_id)
      )
  ) THEN
    RAISE EXCEPTION 'Kuna kipindi kingine kinachogongana kwa darasa/mkondo au mwalimu katika muda huu.';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS school_timetable_validate_refs ON public.school_timetable;
CREATE TRIGGER school_timetable_validate_refs
  BEFORE INSERT OR UPDATE ON public.school_timetable
  FOR EACH ROW EXECUTE FUNCTION public.validate_school_timetable_refs();

DROP POLICY IF EXISTS timetable_admin_manage ON public.school_timetable;
CREATE POLICY timetable_admin_manage ON public.school_timetable
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_active_school_admin_for_school(school_id)
    OR public.is_active_school_staff_for_school(school_id, ARRAY['academic','head_teacher']::text[])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.is_active_school_admin_for_school(school_id)
    OR public.is_active_school_staff_for_school(school_id, ARRAY['academic','head_teacher']::text[])
  );

DROP POLICY IF EXISTS timetable_staff_read_published ON public.school_timetable;
CREATE POLICY timetable_staff_read_published ON public.school_timetable
  FOR SELECT TO authenticated
  USING (
    is_published IS TRUE
    AND (
      EXISTS (
        SELECT 1 FROM public.school_staff_accounts ssa
        WHERE ssa.user_id = (SELECT auth.uid())
          AND ssa.school_id = school_timetable.school_id
          AND ssa.is_active IS TRUE
          AND ssa.role = 'class_teacher'
          AND ssa.class_id = school_timetable.class_id
      )
      OR EXISTS (
        SELECT 1 FROM public.school_staff_accounts ssa
        WHERE ssa.user_id = (SELECT auth.uid())
          AND ssa.school_id = school_timetable.school_id
          AND ssa.is_active IS TRUE
          AND ssa.role = 'teacher'
          AND ssa.teacher_id = school_timetable.teacher_id
      )
    )
  );

COMMENT ON TABLE public.school_timetable IS
  'Weekly school lesson timetable, restricted by school and staff role.';
