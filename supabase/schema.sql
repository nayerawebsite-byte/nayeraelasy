-- ==============================================================================
-- DATABASE SCHEMA FOR FACULTY EDUCATIONAL PLATFORM (SUPABASE / POSTGRESQL)
-- كلية التربية النوعية • جامعة طنطا • منصة تنمية مهارات إنتاج المتاحف الافتراضية
-- ==============================================================================

-- 1. جدول حسابات الطلاب والإدارة (Accounts & Credentials)
create table if not exists public.accounts (
  id text primary key,
  username text unique not null,
  password text not null,
  full_name text default '' not null,
  phone text default '' not null,
  role text default 'student' not null,
  experimental_group text default 'G1' not null,
  gamification_type text default 'progress_bar' not null,
  personality_type text default 'extrovert' not null,
  completed_slides_modules jsonb default '[]'::jsonb,
  total_points int default 0 not null,
  is_profile_completed boolean default false not null,
  is_banned boolean default false not null,
  pre_score int,
  post_score int,
  pre_scale_score int,
  post_scale_score int,
  pre_test_answers jsonb default '{}'::jsonb,
  post_test_answers jsonb default '{}'::jsonb,
  pre_scale_answers jsonb default '{}'::jsonb,
  post_scale_answers jsonb default '{}'::jsonb,
  module_quiz_scores jsonb default '{}'::jsonb,
  activity_submissions jsonb default '{}'::jsonb,
  module_progress text default '0/4' not null,
  status text default 'not_started' not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. جدول بنك الأسئلة (Question Bank)
create table if not exists public.questions (
  id text primary key,
  exam_type text not null, -- pre_test, post_test, module_module-1, etc.
  question_type text default 'multiple_choice' not null, -- multiple_choice, true_false
  question_text text not null,
  options jsonb not null, -- ["أ", "ب", "ج", "د"] أو ["صح", "خطأ"]
  correct_option_index smallint not null,
  order_index int default 1 not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. جدول الموديولات والوحدات التعليمية (Modules)
create table if not exists public.modules (
  id text primary key,
  "order" int default 1 not null,
  title text not null,
  subtitle text default '' not null,
  duration_minutes int default 30 not null,
  images jsonb default '[]'::jsonb,
  slides jsonb default '[]'::jsonb,
  scaffolding jsonb,
  sections jsonb default '[]'::jsonb,
  activity jsonb,
  activities jsonb default '[]'::jsonb,
  self_assessment_questions jsonb default '[]'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. جدول المكتبة الإثرائية (Library Videos)
create table if not exists public.library_videos (
  id text primary key,
  title text not null,
  description text default '' not null,
  youtube_url text not null,
  youtube_id text not null,
  category text default '' not null,
  duration text default '' not null,
  added_at text not null
);

-- ==============================================================================
-- 5. ترقيات الجداول الموجودة مسبقاً (Idempotent Migrations)
-- ==============================================================================
alter table public.accounts add column if not exists experimental_group text default 'G1' not null;
alter table public.accounts add column if not exists gamification_type text default 'progress_bar' not null;
alter table public.accounts add column if not exists personality_type text default 'extrovert' not null;
alter table public.accounts add column if not exists completed_slides_modules jsonb default '[]'::jsonb;
alter table public.accounts add column if not exists total_points int default 0 not null;
alter table public.accounts add column if not exists pre_scale_score int;
alter table public.accounts add column if not exists post_scale_score int;
alter table public.accounts add column if not exists pre_scale_answers jsonb default '{}'::jsonb;
alter table public.accounts add column if not exists post_scale_answers jsonb default '{}'::jsonb;

alter table public.modules add column if not exists activities jsonb default '[]'::jsonb;
alter table public.modules add column if not exists self_assessment_questions jsonb default '[]'::jsonb;

-- ==============================================================================
-- 6. فهارس الأداء العالي (Performance Indexes)
-- ==============================================================================
create index if not exists idx_accounts_role_username
  on public.accounts (role, username);

create index if not exists idx_accounts_role_group_points
  on public.accounts (role, experimental_group, total_points desc)
  where is_banned = false;

create index if not exists idx_questions_exam_type_order
  on public.questions (exam_type, order_index);

create index if not exists idx_modules_order
  on public.modules ("order");

create index if not exists idx_library_videos_added
  on public.library_videos (added_at desc, id asc);

-- ==============================================================================
-- 7. تشديد الأمان RLS (Row Level Security — إغلاق كامل أمام المفتاح العام anon)
-- جميع القراءات والكتابات تتم حصرياً عبر الخادم باستخدام SUPABASE_SERVICE_ROLE_KEY
-- مما يمنع تسريب إجابات الامتحانات أو بيانات الطلاب أو التلاعب المباشر بقاعدة البيانات
-- ==============================================================================
alter table public.accounts enable row level security;
alter table public.questions enable row level security;
alter table public.modules enable row level security;
alter table public.library_videos enable row level security;

-- إزالة سياسات القراءة والرفع المفتوحة السابقة (لإغلاق تسريب الإجابات والسبام)
drop policy if exists "Allow public read access to modules" on public.modules;
drop policy if exists "Allow public read access to library" on public.library_videos;
drop policy if exists "Allow public read access to questions" on public.questions;
drop policy if exists "Allow authenticated & anon uploads to activity files" on storage.objects;

-- ==============================================================================
-- 8. مستودع التخزين السحابي (اختياري للقراءة العامة فقط، الرفع محصور بالخادم)
-- ==============================================================================
insert into storage.buckets (id, name, public)
values ('activity-files', 'activity-files', true)
on conflict (id) do nothing;

drop policy if exists "Allow public read on activity files" on storage.objects;
create policy "Allow public read on activity files"
on storage.objects for select
using (bucket_id = 'activity-files');
