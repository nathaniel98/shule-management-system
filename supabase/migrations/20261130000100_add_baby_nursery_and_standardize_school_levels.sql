-- Standardize school education levels and add early-years classes for every school.
ALTER TABLE public.classes
  DROP CONSTRAINT IF EXISTS classes_education_level_check;

UPDATE public.classes
SET education_level = CASE education_level
  WHEN 'Ordinary Secondary' THEN 'O Level'
  WHEN 'Advanced Secondary' THEN 'A Level'
  ELSE education_level
END;

ALTER TABLE public.classes
  ADD CONSTRAINT classes_education_level_check
  CHECK (education_level = ANY (ARRAY[
    'Baby Class'::text,
    'Nursery'::text,
    'Primary'::text,
    'O Level'::text,
    'A Level'::text
  ]));

INSERT INTO public.classes (school_id, class_name, education_level, sort_order)
SELECT s.id, v.class_name, v.education_level, v.sort_order
FROM public.schools s
CROSS JOIN (VALUES
  ('Baby Class'::text, 'Baby Class'::text, 1),
  ('Nursery'::text, 'Nursery'::text, 2)
) AS v(class_name, education_level, sort_order)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.classes c
  WHERE c.school_id = s.id
    AND lower(trim(c.class_name)) = lower(v.class_name)
    AND c.education_level = v.education_level
);
