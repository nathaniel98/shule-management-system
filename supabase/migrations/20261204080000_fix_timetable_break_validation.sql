-- Tea breaks have no subject; validate school references according to period type.
-- Also treat a school-wide class break as overlapping every stream in that class.
CREATE OR REPLACE FUNCTION public.validate_school_timetable_refs()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.academic_years ay
    WHERE ay.id = NEW.academic_year_id AND ay.school_id = NEW.school_id
  ) THEN
    RAISE EXCEPTION 'Mwaka wa masomo si wa shule hii.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.id = NEW.class_id AND c.school_id = NEW.school_id
  ) THEN
    RAISE EXCEPTION 'Darasa si la shule hii.';
  END IF;

  IF NEW.entry_type = 'lesson' THEN
    IF NEW.subject_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.subjects s
      WHERE s.id = NEW.subject_id AND s.school_id = NEW.school_id
    ) THEN
      RAISE EXCEPTION 'Somo si la shule hii.';
    END IF;
  ELSIF NEW.entry_type = 'break' THEN
    IF NEW.subject_id IS NOT NULL OR NEW.teacher_id IS NOT NULL OR NEW.stream_id IS NOT NULL THEN
      RAISE EXCEPTION 'Mapumziko ya shule hayahitaji somo, mwalimu au mkondo.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Aina ya kipindi si sahihi.';
  END IF;

  IF NEW.stream_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.streams st
    WHERE st.id = NEW.stream_id AND st.class_id = NEW.class_id
  ) THEN
    RAISE EXCEPTION 'Mkondo si wa darasa hili.';
  END IF;

  IF NEW.teacher_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.teachers t
    WHERE t.id = NEW.teacher_id AND t.school_id = NEW.school_id
  ) THEN
    RAISE EXCEPTION 'Mwalimu si wa shule hii.';
  END IF;

  -- Avoid overlapping periods for the same class/stream or teacher.
  -- A break is class-wide, so it conflicts with all streams in that class.
  IF EXISTS (
    SELECT 1 FROM public.school_timetable tt
    WHERE tt.school_id = NEW.school_id
      AND tt.academic_year_id = NEW.academic_year_id
      AND tt.day_of_week = NEW.day_of_week
      AND tt.id IS DISTINCT FROM NEW.id
      AND tt.start_time < NEW.end_time AND NEW.start_time < tt.end_time
      AND (
        (
          tt.class_id = NEW.class_id
          AND (
            NEW.entry_type = 'break'
            OR tt.entry_type = 'break'
            OR tt.stream_id IS NOT DISTINCT FROM NEW.stream_id
          )
        )
        OR (NEW.teacher_id IS NOT NULL AND tt.teacher_id = NEW.teacher_id)
      )
  ) THEN
    RAISE EXCEPTION 'Kuna kipindi kingine kinachogongana kwa darasa/mkondo au mwalimu katika muda huu.';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
