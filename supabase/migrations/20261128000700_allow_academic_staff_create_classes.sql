-- Allow active Academic staff to create classes only in their assigned school.
-- Uses a SECURITY DEFINER helper so the policy can safely inspect staff accounts.
CREATE POLICY classes_insert_academic_staff
  ON public.classes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    school_id IS NOT NULL
    AND public.is_active_school_staff_for_school(
      school_id,
      ARRAY['academic']::text[]
    )
  );
