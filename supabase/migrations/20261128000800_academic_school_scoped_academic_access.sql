-- Give active Academic staff the same school-scoped access as School Admin
-- to academic records only. This deliberately excludes fees, payroll, user
-- administration, school settings, and platform-wide school management.

-- Tables with a direct school_id.
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'students',
    'teachers',
    'classes',
    'subjects',
    'academic_years',
    'exams'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS academic_manage_%I ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY academic_manage_%I ON public.%I
       FOR ALL TO authenticated
       USING (public.is_active_school_staff_for_school(school_id, ARRAY[''academic'']::text[]))
       WITH CHECK (public.is_active_school_staff_for_school(school_id, ARRAY[''academic'']::text[]))',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Streams inherit their school scope from the parent class.
DROP POLICY IF EXISTS academic_manage_streams ON public.streams;
CREATE POLICY academic_manage_streams
ON public.streams
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.id = streams.class_id
      AND public.is_active_school_staff_for_school(c.school_id, ARRAY['academic']::text[])
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.id = streams.class_id
      AND public.is_active_school_staff_for_school(c.school_id, ARRAY['academic']::text[])
  )
);

-- Exam subjects inherit school scope from their exam.
DROP POLICY IF EXISTS academic_manage_exam_subjects ON public.exam_subjects;
CREATE POLICY academic_manage_exam_subjects
ON public.exam_subjects
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_subjects.exam_id
      AND public.is_active_school_staff_for_school(e.school_id, ARRAY['academic']::text[])
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_subjects.exam_id
      AND public.is_active_school_staff_for_school(e.school_id, ARRAY['academic']::text[])
  )
);

-- Enrolments must match the student's and class's school.
DROP POLICY IF EXISTS academic_manage_student_enrollments ON public.student_enrollments;
CREATE POLICY academic_manage_student_enrollments
ON public.student_enrollments
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.students s
    JOIN public.classes c ON c.id = student_enrollments.class_id
    JOIN public.academic_years ay ON ay.id = student_enrollments.academic_year_id
    WHERE s.id = student_enrollments.student_id
      AND s.school_id = c.school_id
      AND s.school_id = ay.school_id
      AND public.is_active_school_staff_for_school(s.school_id, ARRAY['academic']::text[])
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.students s
    JOIN public.classes c ON c.id = student_enrollments.class_id
    JOIN public.academic_years ay ON ay.id = student_enrollments.academic_year_id
    WHERE s.id = student_enrollments.student_id
      AND s.school_id = c.school_id
      AND s.school_id = ay.school_id
      AND public.is_active_school_staff_for_school(s.school_id, ARRAY['academic']::text[])
  )
);

-- Results must belong to an exam and enrolment from the same assigned school.
DROP POLICY IF EXISTS academic_manage_student_results ON public.student_results;
CREATE POLICY academic_manage_student_results
ON public.student_results
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.exam_subjects es
    JOIN public.exams e ON e.id = es.exam_id
    JOIN public.student_enrollments se ON se.id = student_results.enrollment_id
    JOIN public.students s ON s.id = se.student_id
    WHERE es.id = student_results.exam_subject_id
      AND e.school_id = s.school_id
      AND public.is_active_school_staff_for_school(e.school_id, ARRAY['academic']::text[])
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.exam_subjects es
    JOIN public.exams e ON e.id = es.exam_id
    JOIN public.student_enrollments se ON se.id = student_results.enrollment_id
    JOIN public.students s ON s.id = se.student_id
    WHERE es.id = student_results.exam_subject_id
      AND e.school_id = s.school_id
      AND public.is_active_school_staff_for_school(e.school_id, ARRAY['academic']::text[])
  )
);

-- Academic can use school identity assets when generating academic reports.
DROP POLICY IF EXISTS academic_read_school_branding ON public.school_branding;
CREATE POLICY academic_read_school_branding
ON public.school_branding
FOR SELECT TO authenticated
USING (public.is_active_school_staff_for_school(school_id, ARRAY['academic']::text[]));
