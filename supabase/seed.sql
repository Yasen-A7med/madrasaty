-- seed.sql
-- Idempotent structural catalog seed for Madrasaty (منصة مدرستي — Official 2026/2027 Public Arabic K-12 & Halls).
-- Zero hardcoded user credentials, passwords, or demo accounts.

DO $$
DECLARE
  v_school_id uuid := '11111111-1111-4111-8111-111111111101';

  v_hall_1 uuid := '55555555-5555-4555-8555-555555555501';
  v_hall_2 uuid := '55555555-5555-4555-8555-555555555502';
  v_hall_3 uuid := '55555555-5555-4555-8555-555555555503';
  v_hall_4 uuid := '55555555-5555-4555-8555-555555555504';
BEGIN
  -- 1. Reference School
  INSERT INTO public.schools (
    id, slug, name_ar, name_en, governorate, directorate,
    logo_url, brand_color_hex, default_buffer_minutes, is_active
  ) VALUES (
    v_school_id,
    'ali-bin-abi-talib',
    'مدرسة علي بن أبي طالب الثانوية بنين',
    'Ali Ibn Abi Talib Boys Secondary School',
    'القاهرة',
    'إدارة المرج التعليمية',
    '/tenants/ali-bin-abi-talib/logo.webp',
    '#011738',
    15,
    true
  )
  ON CONFLICT (slug) DO UPDATE SET
    name_ar = EXCLUDED.name_ar,
    name_en = EXCLUDED.name_en,
    brand_color_hex = EXCLUDED.brand_color_hex,
    default_buffer_minutes = EXCLUDED.default_buffer_minutes,
    logo_url = EXCLUDED.logo_url;

  SELECT id INTO v_school_id FROM public.schools WHERE slug = 'ali-bin-abi-talib';

  -- 2. Official 2026/2027 Public Arabic K-12 Grades, Tracks & Subjects (15 Grades)
  PERFORM public.seed_school_k12_curriculum(v_school_id);

  -- 3. Physical Lecture Halls
  INSERT INTO public.halls (
    id, school_id, code, name_ar, building_ar, floor_label_ar, max_capacity, status, amenities
  ) VALUES
    (v_hall_1, v_school_id, 'HALL-1',   'قاعة ١',        'المبنى الرئيسي', 'الدور الأول',  60, 'active', '{"projector": true, "ac": true}'::jsonb),
    (v_hall_2, v_school_id, 'HALL-2',   'قاعة ٢',        'المبنى الرئيسي', 'الدور الثاني', 50, 'active', '{"projector": true, "ac": true}'::jsonb),
    (v_hall_3, v_school_id, 'ROOM-104', 'قاعة ١٠٤',      'جناح العلوم',    'الدور الأول',  35, 'active', '{"smartboard": true}'::jsonb),
    (v_hall_4, v_school_id, 'CS-LAB',   'معمل الحاسب',   'جناح المعامل',   'الدور الأرضي', 30, 'active', '{"workstations": 30}'::jsonb)
  ON CONFLICT (school_id, code) DO UPDATE SET
    name_ar = EXCLUDED.name_ar,
    max_capacity = EXCLUDED.max_capacity;
END $$;
