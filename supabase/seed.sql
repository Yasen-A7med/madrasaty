-- seed.sql
-- Idempotent structural catalog seed for Modarrag (Production Reference Schools, SEC_2_BACC Tracks/Subjects, Halls).
-- Zero hardcoded user credentials, passwords, or demo accounts.

DO $$
DECLARE
  v_school_id uuid := '11111111-1111-4111-8111-111111111101';
  v_grade_id uuid := '22222222-2222-4222-8222-222222222201';

  v_track_eng uuid := '33333333-3333-4333-8333-333333333301';
  v_track_med uuid := '33333333-3333-4333-8333-333333333302';
  v_track_bus uuid := '33333333-3333-4333-8333-333333333303';
  v_track_art uuid := '33333333-3333-4333-8333-333333333304';

  v_subj_arabic uuid := '44444444-4444-4444-8444-444444444401';
  v_subj_english uuid := '44444444-4444-4444-8444-444444444402';
  v_subj_history uuid := '44444444-4444-4444-8444-444444444403';
  v_subj_finance uuid := '44444444-4444-4444-8444-444444444404';
  v_subj_prog uuid := '44444444-4444-4444-8444-444444444405';
  v_subj_chem uuid := '44444444-4444-4444-8444-444444444406';
  v_subj_math uuid := '44444444-4444-4444-8444-444444444407';
  v_subj_phys uuid := '44444444-4444-4444-8444-444444444408';
  v_subj_biz uuid := '44444444-4444-4444-8444-444444444409';
  v_subj_acct uuid := '44444444-4444-4444-8444-444444444410';
  v_subj_psych uuid := '44444444-4444-4444-8444-444444444411';
  v_subj_ital uuid := '44444444-4444-4444-8444-444444444412';
  v_subj_fren uuid := '44444444-4444-4444-8444-444444444413';
  v_subj_germ uuid := '44444444-4444-4444-8444-444444444414';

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
    '#0A1F44',
    15,
    true
  )
  ON CONFLICT (slug) DO UPDATE SET
    name_ar = EXCLUDED.name_ar,
    name_en = EXCLUDED.name_en,
    default_buffer_minutes = EXCLUDED.default_buffer_minutes,
    logo_url = EXCLUDED.logo_url;

  SELECT id INTO v_school_id FROM public.schools WHERE slug = 'ali-bin-abi-talib';

  -- 2. Grade SEC_2_BACC Only
  INSERT INTO public.academic_grades (
    id, school_id, code, name_ar, name_en, sort_order, is_active
  ) VALUES (
    v_grade_id,
    v_school_id,
    'SEC_2_BACC',
    'الصف الثاني الثانوي (نظام البكالوريا)',
    'Grade 11 — 2nd Secondary Baccalaureate',
    1,
    true
  )
  ON CONFLICT (school_id, code) DO UPDATE SET
    name_ar = EXCLUDED.name_ar,
    name_en = EXCLUDED.name_en;

  SELECT id INTO v_grade_id FROM public.academic_grades WHERE school_id = v_school_id AND code = 'SEC_2_BACC';

  -- 3. Four Baccalaureate Tracks
  INSERT INTO public.academic_tracks (
    id, school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active
  ) VALUES
    (v_track_eng, v_school_id, v_grade_id, 'ENG_TRACK', 'مسار الهندسة وعلوم الحاسب', 'Engineering & Computer Science Track', '#2563EB', 'cpu', 1, true),
    (v_track_med, v_school_id, v_grade_id, 'MED_TRACK', 'مسار الطب وعلوم الحياة', 'Medicine & Life Sciences Track', '#059669', 'microscope', 2, true),
    (v_track_bus, v_school_id, v_grade_id, 'BUS_TRACK', 'مسار الأعمال', 'Business Track', '#D97706', 'briefcase', 3, true),
    (v_track_art, v_school_id, v_grade_id, 'ART_TRACK', 'مسار الآداب والفنون', 'Arts & Humanities Track', '#7C3AED', 'book-open', 4, true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE SET
    name_ar = EXCLUDED.name_ar,
    color_hex = EXCLUDED.color_hex;

  SELECT id INTO v_track_eng FROM public.academic_tracks WHERE school_id = v_school_id AND grade_id = v_grade_id AND code = 'ENG_TRACK';
  SELECT id INTO v_track_med FROM public.academic_tracks WHERE school_id = v_school_id AND grade_id = v_grade_id AND code = 'MED_TRACK';
  SELECT id INTO v_track_bus FROM public.academic_tracks WHERE school_id = v_school_id AND grade_id = v_grade_id AND code = 'BUS_TRACK';
  SELECT id INTO v_track_art FROM public.academic_tracks WHERE school_id = v_school_id AND grade_id = v_grade_id AND code = 'ART_TRACK';

  -- 4. Official 2026/2027 2nd Secondary Baccalaureate Subjects (400 graded marks: 3 shared + 1 chosen specialization)
  INSERT INTO public.subjects (
    id, school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active
  ) VALUES
    (v_subj_arabic,  v_school_id, v_grade_id, 'ARABIC_LANG',        'اللغة العربية',               'Arabic Language',           'common',         NULL,          '#1E3A8A', true),
    (v_subj_english, v_school_id, v_grade_id, 'ENGLISH_LANG',       'اللغة الأجنبية الأولى',        'First Foreign Language',    'common',         NULL,          '#0284C7', true),
    (v_subj_history, v_school_id, v_grade_id, 'HISTORY',            'التاريخ المصري',              'Egyptian History',          'common',         NULL,          '#B45309', true),
    (v_subj_finance, v_school_id, v_grade_id, 'FINANCIAL_LITERACY', 'الثقافة المالية',             'Financial Literacy',        'common',         'NON_GRADED',  '#047857', true),
    (gen_random_uuid(), v_school_id, v_grade_id, 'PHYSICAL_EDUCATION', 'التربية الرياضية',         'Physical Education',        'common',         'NON_GRADED',  '#0D9488', true),
    (v_subj_prog,    v_school_id, v_grade_id, 'PROGRAMMING_CS',     'البرمجة والذكاء الاصطناعي',  'Programming & AI',          'track_elective', 'TRACK_SPEC',  '#2563EB', true),
    (v_subj_chem,    v_school_id, v_grade_id, 'CHEMISTRY',          'الكيمياء',                    'Chemistry',                 'track_elective', 'TRACK_SPEC',  '#059669', true),
    (v_subj_math,    v_school_id, v_grade_id, 'MATHEMATICS',        'الرياضيات',                   'Mathematics',               'track_elective', 'TRACK_SPEC',  '#1D4ED8', true),
    (v_subj_phys,    v_school_id, v_grade_id, 'PHYSICS',            'الفيزياء',                    'Physics',                   'track_elective', 'TRACK_SPEC',  '#0F766E', true),
    (v_subj_biz,     v_school_id, v_grade_id, 'BUSINESS_ADMIN',     'إدارة الأعمال',               'Business Administration',   'track_elective', 'TRACK_SPEC',  '#D97706', true),
    (v_subj_acct,    v_school_id, v_grade_id, 'ACCOUNTING',         'المحاسبة',                    'Accounting',                'track_elective', 'TRACK_SPEC',  '#B45309', true),
    (v_subj_psych,   v_school_id, v_grade_id, 'PSYCHOLOGY',         'علم النفس',                   'Psychology',                'track_elective', 'TRACK_SPEC',  '#7C3AED', true),
    (v_subj_ital,    v_school_id, v_grade_id, 'SECOND_LANG_IT',     'اللغة الإيطالية',             'Italian (2nd Lang)',        'track_elective', 'SECOND_LANG', '#6D28D9', true),
    (v_subj_fren,    v_school_id, v_grade_id, 'SECOND_LANG_FR',     'اللغة الفرنسية',              'French (2nd Lang)',         'track_elective', 'SECOND_LANG', '#4338CA', true),
    (v_subj_germ,    v_school_id, v_grade_id, 'SECOND_LANG_DE',     'اللغة الألمانية',             'German (2nd Lang)',         'track_elective', 'SECOND_LANG', '#3730A3', true)
  ON CONFLICT (school_id, code) DO UPDATE SET
    name_ar = EXCLUDED.name_ar,
    subject_type = EXCLUDED.subject_type,
    elective_group_code = EXCLUDED.elective_group_code;

  -- 5. Track Subject Map
  INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code) VALUES
    (v_school_id, v_track_eng, v_subj_prog, false, 'TRACK_SPEC'),
    (v_school_id, v_track_eng, v_subj_chem, false, 'TRACK_SPEC'),
    (v_school_id, v_track_med, v_subj_math, false, 'TRACK_SPEC'),
    (v_school_id, v_track_med, v_subj_phys, false, 'TRACK_SPEC'),
    (v_school_id, v_track_bus, v_subj_biz, false, 'TRACK_SPEC'),
    (v_school_id, v_track_bus, v_subj_acct, false, 'TRACK_SPEC'),
    (v_school_id, v_track_art, v_subj_psych, false, 'TRACK_SPEC'),
    (v_school_id, v_track_art, v_subj_ital, false, 'SECOND_LANG'),
    (v_school_id, v_track_art, v_subj_fren, false, 'SECOND_LANG'),
    (v_school_id, v_track_art, v_subj_germ, false, 'SECOND_LANG')
  ON CONFLICT (track_id, subject_id) DO UPDATE SET
    is_mandatory = EXCLUDED.is_mandatory,
    elective_group_code = EXCLUDED.elective_group_code;

  -- 6. Physical Lecture Halls
  INSERT INTO public.halls (
    id, school_id, code, name_ar, building_ar, floor_label_ar, max_capacity, status, amenities
  ) VALUES
    (v_hall_1, v_school_id, 'HALL-1',   'مدرج ١',        'المبنى الرئيسي', 'الدور الأول',  60, 'active', '{"projector": true, "ac": true}'::jsonb),
    (v_hall_2, v_school_id, 'HALL-2',   'مدرج ٢',        'المبنى الرئيسي', 'الدور الثاني', 50, 'active', '{"projector": true, "ac": true}'::jsonb),
    (v_hall_3, v_school_id, 'ROOM-104', 'قاعة ١٠٤',      'جناح العلوم',    'الدور الأول',  35, 'active', '{"smartboard": true}'::jsonb),
    (v_hall_4, v_school_id, 'CS-LAB',   'معمل الحاسب',   'جناح المعامل',   'الدور الأرضي', 30, 'active', '{"workstations": 30}'::jsonb)
  ON CONFLICT (school_id, code) DO UPDATE SET
    name_ar = EXCLUDED.name_ar,
    max_capacity = EXCLUDED.max_capacity;
END $$;
