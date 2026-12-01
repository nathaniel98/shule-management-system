CREATE TABLE IF NOT EXISTS public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  person_type text NOT NULL CHECK (person_type IN ('student','teacher','staff')),
  person_id uuid NOT NULL,
  attendance_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL CHECK (status IN ('present','absent','late','excused')),
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  notes text,
  marked_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, person_type, person_id, attendance_date)
);
CREATE INDEX IF NOT EXISTS attendance_records_school_date_idx ON public.attendance_records(school_id, attendance_date);
CREATE INDEX IF NOT EXISTS attendance_records_class_date_idx ON public.attendance_records(class_id, attendance_date);
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS attendance_records_read_school ON public.attendance_records;
CREATE POLICY attendance_records_read_school ON public.attendance_records FOR SELECT TO authenticated USING (public.is_super_admin() OR public.is_active_school_admin_for_school(school_id));
DROP POLICY IF EXISTS attendance_records_insert_school ON public.attendance_records;
CREATE POLICY attendance_records_insert_school ON public.attendance_records FOR INSERT TO authenticated WITH CHECK ((public.is_super_admin() OR public.is_active_school_admin_for_school(school_id)) AND marked_by = auth.uid());
DROP POLICY IF EXISTS attendance_records_update_school ON public.attendance_records;
CREATE POLICY attendance_records_update_school ON public.attendance_records FOR UPDATE TO authenticated USING (public.is_super_admin() OR public.is_active_school_admin_for_school(school_id)) WITH CHECK ((public.is_super_admin() OR public.is_active_school_admin_for_school(school_id)) AND marked_by = auth.uid());